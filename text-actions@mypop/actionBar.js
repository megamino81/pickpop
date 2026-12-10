import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {log} from './log.js';

const GAP = 14;
const RESULT_WIDTH = 360;   // px; label wraps against this
const MAX_RESULT_LINES = 15; // up to this many lines grow the bar; beyond it, scroll
const DRAG_POLL_MS = 16;     // ~60 fps while dragging the handle

export class ActionBar {
    constructor() {
        this._token = 0;
        this._anchor = null;
        this._moved = false;   // true once the user dragged the bar; then _place() keeps its position
        this._dragTimer = 0;

        this._actor = new St.BoxLayout({
            style_class: 'text-actions-bar',
            vertical: true,
            reactive: true,
            visible: false,
        });
        this._handle = new St.BoxLayout({
            style_class: 'text-actions-handle',
            reactive: true,
            track_hover: true,
        });
        this._handle.add_child(new St.Widget({
            style_class: 'text-actions-grip',
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this._handle.connect('button-press-event', (_a, event) => this._onHandlePress(event));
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
            width: RESULT_WIDTH,
        });
        this._scroll.add_child(content);
        this._noteLabel = new St.Label({style_class: 'text-actions-note', visible: false});
        this._result.add_child(this._noteLabel);
        this._result.add_child(this._scroll);
        this._result.add_child(this._copyResult);
        this._actor.add_child(this._handle);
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
        this._moved = false;
        this._stopDrag();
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
        this._stopDrag();
        this._disconnectDismiss();
        this._actor.hide();
    }

    destroy() {
        this._stopDrag();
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
                this._showResult(res.text, false, res.note);
            else
                this.hide();
        } catch (e) {
            if (token !== this._token)
                return;
            console.error(`[text-actions] ${action.id} failed`, e);
            this._showResult(`오류: ${e.message}`, true);
        }
    }

    _showResult(text, isError, note = null) {
        log('showResult', isError ? 'error' : 'ok', text.length);
        this._noteLabel.text = note ?? '';
        this._noteLabel.visible = !!note;
        this._resultLabel.text = text;
        if (isError)
            this._resultLabel.add_style_class_name('error');
        else
            this._resultLabel.remove_style_class_name('error');
        this._copyResult.visible = !isError;
        this._result.show();
        this._fitResultHeight();
        this._place();
    }

    /**
     * Size the scroll area from the measured text height instead of relying on
     * CSS max-height: grow freely up to MAX_RESULT_LINES lines (no scrollbar),
     * and only beyond that fix the height and enable scrolling.
     */
    _fitResultHeight() {
        const label = this._resultLabel;
        const [, textHeight] = label.get_preferred_height(RESULT_WIDTH);
        const lineHeight = this._lineHeight();
        const maxHeight = Math.ceil(lineHeight * MAX_RESULT_LINES);
        const needsScroll = textHeight > maxHeight + 1;

        this._scroll.vscrollbar_policy = needsScroll
            ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER;
        this._scroll.set_height(needsScroll ? maxHeight : Math.ceil(textHeight));
        if (!needsScroll)
            this._scroll.vadjustment.value = 0;
        log('result height', Math.round(textHeight), 'max', maxHeight, 'scroll', needsScroll);
    }

    _lineHeight() {
        if (!this._lineHeightPx) {
            // Measure a single line in the label's own style, once.
            const saved = this._resultLabel.text;
            this._resultLabel.text = 'Ag';
            this._lineHeightPx = this._resultLabel.get_preferred_height(-1)[1];
            this._resultLabel.text = saved;
        }
        return this._lineHeightPx;
    }

    /** Work area of the monitor containing (x, y); no Meta rect types needed. */
    _workAreaAt(x, y) {
        const monitors = Main.layoutManager.monitors;
        let monitor = monitors.findIndex(m =>
            x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height);
        if (monitor < 0)
            monitor = Main.layoutManager.primaryIndex;
        return Main.layoutManager.getWorkAreaForMonitor(monitor);
    }

    _place() {
        const [, w] = this._actor.get_preferred_width(-1);
        const [, h] = this._actor.get_preferred_height(w);

        if (this._moved) {
            // The user placed the bar: keep its top-left corner (it grows
            // downward) and only make sure it stays on screen.
            const [cx, cy] = this._actor.get_position();
            this._setClamped(cx, cy, w, h);
            return;
        }

        const {x, y} = this._anchor;
        const area = this._workAreaAt(x, y);

        let px = Math.round(x - w / 2);
        px = Math.max(area.x, Math.min(px, area.x + area.width - w));

        let py = Math.round(y + GAP);
        if (py + h > area.y + area.height)
            py = Math.round(y - GAP - h); // flip above the pointer
        py = Math.max(area.y, py);

        this._actor.set_position(px, py);
    }

    _setClamped(x, y, w, h) {
        const area = this._workAreaAt(x + w / 2, y + h / 2);
        const px = Math.max(area.x, Math.min(Math.round(x), area.x + area.width - w));
        const py = Math.max(area.y, Math.min(Math.round(y), area.y + area.height - h));
        this._actor.set_position(px, py);
    }

    _onHandlePress(event) {
        if (event.get_button() !== 1)
            return Clutter.EVENT_PROPAGATE;

        // Pointer is polled (like the selection watcher) instead of relying on
        // motion events: it keeps working when the pointer leaves the handle.
        const [px, py] = global.get_pointer();
        const [ax, ay] = this._actor.get_position();
        const offX = px - ax;
        const offY = py - ay;
        this._moved = true;
        log('drag start');

        this._stopDrag();
        this._dragTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, DRAG_POLL_MS, () => {
            const [x, y, mods] = global.get_pointer();
            if (!(mods & Clutter.ModifierType.BUTTON1_MASK)) {
                this._dragTimer = 0;
                log('drag end');
                return GLib.SOURCE_REMOVE;
            }
            const [w, h] = this._actor.get_size();
            this._setClamped(x - offX, y - offY, w, h);
            return GLib.SOURCE_CONTINUE;
        });
        return Clutter.EVENT_STOP;
    }

    _stopDrag() {
        if (this._dragTimer) {
            GLib.source_remove(this._dragTimer);
            this._dragTimer = 0;
        }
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
