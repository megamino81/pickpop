import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SelectionWatcher} from './selectionWatcher.js';
import {ActionBar} from './actionBar.js';
import {DeepLClient} from './deepl.js';
import {createActions} from './actions/registry.js';

export default class TextActionsExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._deepl = new DeepLClient(this._settings);
        this._actions = createActions({settings: this._settings, deepl: this._deepl});
        this._bar = new ActionBar();
        this._watcher = new SelectionWatcher({
            maxLength: () => this._settings.get_int('max-length'),
            isOverOwn: (x, y) => this._bar.containsPoint(x, y),
            onPressOutside: () => this._bar.hide(),
            onSelection: ctx => {
                const available = this._actions.filter(a => a.isAvailable(ctx));
                this._bar.show(ctx, available);
            },
        });
        this._watcher.enable();
    }

    disable() {
        this._watcher?.disable();
        this._watcher = null;
        this._bar?.destroy();
        this._bar = null;
        this._deepl?.destroy();
        this._deepl = null;
        this._actions = null;
        this._settings = null;
    }
}
