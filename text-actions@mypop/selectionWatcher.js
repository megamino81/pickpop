import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {log} from './log.js';

const POLL_MS = 50;
const SETTLE_MS = 120;     // wait after release so the app can finalize PRIMARY
const DRAG_WINDOW_MS = 600; // owner change this soon after a button-1 hold counts as a mouse selection

const nowMs = () => GLib.get_monotonic_time() / 1000;

/**
 * Detects "user finished selecting text with the mouse" in any app.
 *
 * Mouse state is polled via global.get_pointer() instead of relying on stage
 * events: on Wayland, events over client windows are not reliably delivered to
 * the shell's stage handlers.
 *
 * Flow: PRIMARY owner-changed while (or shortly after) button 1 was held
 * -> wait for release + settle -> read PRIMARY -> notify at the pointer.
 */
export class SelectionWatcher {
    constructor({onSelection, onPressOutside, maxLength, isOverOwn}) {
        this._onSelection = onSelection;
        this._onPressOutside = onPressOutside;
        this._maxLength = maxLength;
        this._isOverOwn = isOverOwn;

        this._down = false;
        this._otherDown = false;
        this._lastDownTime = 0;
        this._pending = false;
        this._releaseTime = 0;
        this._pollId = 0;
    }

    enable() {
        this._selection = global.display.get_selection();
        this._ownerId = this._selection.connect('owner-changed', (_s, type, _src) => {
            log('owner-changed', type === Meta.SelectionType.SELECTION_PRIMARY ? 'PRIMARY' : type);
            if (type === Meta.SelectionType.SELECTION_PRIMARY)
                this._onOwnerChanged();
        });
        this._pollId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
            this._poll();
            return GLib.SOURCE_CONTINUE;
        });
        log('watcher enabled');
    }

    disable() {
        if (this._pollId) {
            GLib.source_remove(this._pollId);
            this._pollId = 0;
        }
        if (this._ownerId) {
            this._selection.disconnect(this._ownerId);
            this._ownerId = 0;
        }
        this._selection = null;
    }

    _poll() {
        const [x, y, mods] = global.get_pointer();
        const down = (mods & Clutter.ModifierType.BUTTON1_MASK) !== 0;
        const t = nowMs();

        // Middle/right button presses never start a selection, but pressing
        // them outside the bar (e.g. right-click for a context menu) dismisses it.
        const otherDown = (mods & (Clutter.ModifierType.BUTTON2_MASK |
                                   Clutter.ModifierType.BUTTON3_MASK)) !== 0;
        if (otherDown && !this._otherDown && !this._isOverOwn(x, y))
            this._onPressOutside();
        this._otherDown = otherDown;

        if (down && !this._down) {
            // press
            this._lastDownTime = t;
            const over = this._isOverOwn(x, y);
            this._ignoreThisGesture = over;
            if (!over)
                this._onPressOutside();
        } else if (!down && this._down) {
            // release
            this._releaseTime = t;
            log('release at', Math.round(x), Math.round(y), 'pending=', this._pending);
        }
        if (down)
            this._lastDownTime = t;
        this._down = down;

        if (this._pending && !down && t - this._releaseTime >= SETTLE_MS) {
            this._pending = false;
            this._readAndNotify(x, y);
        }
    }

    _onOwnerChanged() {
        const t = nowMs();
        if (this._ignoreThisGesture)
            return;
        if (this._down || t - this._lastDownTime < DRAG_WINDOW_MS) {
            this._pending = true;
            if (!this._down)
                this._releaseTime = Math.max(this._releaseTime, t - 1);
        } else {
            log('ignored: no recent mouse hold (keyboard/programmatic change)');
        }
    }

    _readAndNotify(x, y) {
        St.Clipboard.get_default().get_text(St.ClipboardType.PRIMARY, (_cb, text) => {
            const trimmed = text?.trim();
            log('read PRIMARY, length =', trimmed?.length ?? 0);
            if (!trimmed || trimmed.length > this._maxLength())
                return;
            this._onSelection({text: trimmed, x, y});
        });
    }
}
