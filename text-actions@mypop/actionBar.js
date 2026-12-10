import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {log} from './log.js';

const GAP = 14;

export class ActionBar {
    constructor() {
        this._token = 0;
        this._anchor = null;

        this._actor = new St.BoxLayout({
            style_class: 'text-actions-bar',
            vertical: true,
            reactive: true,
            visible: false,
        });
        this._row = new St.BoxLayout({style_class: 'text-actions-row'});
        this._result = new St.BoxLayout({
            style_class: 'text-actions-result',
            vertical: true,
            visible: false,
        });
        this._resultLabel = new St.Label({
            style_class: 'text-actions-result-label',
            x_expand: true,
        });
        const ct = this._resultLabel.clutter_text;
        ct.line_wrap = true;
        ct.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        ct.ellipsize = Pango.EllipsizeMode.NONE;

        this._copyResult = new St.Button({
            style_class: 'text-actions-copy',
            label: '결과 복사',
            x_align: Clutter.ActorAlign.END,
        });
        this._copyResult.connect('clicked', () => {
            St.Clipboard.get_default().set_text(
                St.ClipboardType.CLIPBOARD, this._resultLabel.text);
            this.hide();
        });

        // Fixed-width scroll area: gives the label a width to wrap against and
        // caps the height for very long translations.
        const content = new St.BoxLayout({vertical: true, x_expand: true});
        content.add_child(this._resultLabel);
        this._scroll = new St.ScrollView({
            style_class: 'text-actions-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        this._scroll.add_child(content);
        this._result.add_child(this._scroll);
        this._result.add_child(this._copyResult);
        this._actor.add_child(this._row);
        this._actor.add_child(this._result);
        Main.uiGroup.add_child(this._actor);
    }

    containsPoint(x, y) {
        if (!this._actor.visible)
            return false;
        const [ax, ay] = this._actor.get_transformed_position();
        const [aw, ah] = this._actor.get_transformed_size();
        const pad = 4;
        const inside = x >= ax - pad && x <= ax + aw + pad &&
                       y >= ay - pad && y <= ay + ah + pad;
        log('hit-test', Math.round(x), Math.round(y), 'bar',
            Math.round(ax), Math.round(ay), Math.round(aw), Math.round(ah), '->', inside);
        return inside;
    }

    owns(actor) {
        return !!actor && this._actor.contains(actor);
    }

    show(ctx, actions) {
        this._token++;
        if (actions.length === 0) {
            this.hide();
            return;
        }
        this._ctx = ctx;
        this._anchor = {x: ctx.x, y: ctx.y};
        this._row.destroy_all_children();
        this._result.hide();

        for (const action of actions) {
            const button = new St.Button({
                style_class: 'text-actions-button',
                label: action.label,
                can_focus: true,
            });
            button.connect('clicked', () => {
                log('clicked', action.id);
                this._run(action);
            });
            this._row.add_child(button);
        }

        this._actor.set_position(Math.round(ctx.x), Math.round(ctx.y));
        this._place();
        this._actor.show();
        this._connectDismiss();
    }

    hide() {
        log('hide');
        this._token++;
        this._disconnectDismiss();
        this._actor.hide();
    }

    destroy() {
        this._disconnectDismiss();
        this._actor.destroy();
        this._actor = null;
    }

    async _run(action) {
        const token = ++this._token;
        const ctx = this._ctx;
        log('run', action.id);
        try {
            if (action.async)
                this._showResult(`${action.label} 중…`, false);
            const res = await action.run(ctx);
            log('done', action.id, 'token ok =', token === this._token, 'has text =', !!res?.text);
            if (token !== this._token)
                return; // bar was closed or reused meanwhile
            if (res?.text)
                this._showResult(res.text, false);
            else
                this.hide();
        } catch (e) {
            if (token !== this._token)
                return;
            console.error(`[text-actions] ${action.id} failed`, e);
            this._showResult(`오류: ${e.message}`, true);
        }
    }

    _showResult(text, isError) {
        log('showResult', isError ? 'error' : 'ok', text.length);
        this._resultLabel.text = text;
        if (isError)
            this._resultLabel.add_style_class_name('error');
        else
            this._resultLabel.remove_style_class_name('error');
        this._copyResult.visible = !isError;
        this._result.show();
        this._place();
    }

    _place() {
        const {x, y} = this._anchor;
        const [, w] = this._actor.get_preferred_width(-1);
        const [, h] = this._actor.get_preferred_height(w);

        // Find the monitor containing the point (no Meta rect types needed).
        const monitors = Main.layoutManager.monitors;
        let monitor = monitors.findIndex(m =>
            x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height);
        if (monitor < 0)
            monitor = Main.layoutManager.primaryIndex;
        const area = Main.layoutManager.getWorkAreaForMonitor(monitor);

        let px = Math.round(x - w / 2);
        px = Math.max(area.x, Math.min(px, area.x + area.width - w));

        let py = Math.round(y + GAP);
        if (py + h > area.y + area.height)
            py = Math.round(y - GAP - h); // flip above the pointer
        py = Math.max(area.y, py);

        this._actor.set_position(px, py);
    }

    _connectDismiss() {
        if (this._dismissId)
            return;
        this._dismissId = global.stage.connect('captured-event', (_a, event) => {
            const type = event.type();
            if (type === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape)
                this.hide();
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _disconnectDismiss() {
        if (this._dismissId) {
            global.stage.disconnect(this._dismissId);
            this._dismissId = 0;
        }
    }
}
