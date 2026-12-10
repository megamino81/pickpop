import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class TextActionsPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        const deepl = new Adw.PreferencesGroup({
            title: 'DeepL',
            description: '번역 대상 언어는 한국어(KO)로 고정입니다. Free 키는 ":fx"로 끝납니다.',
        });
        const keyRow = new Adw.PasswordEntryRow({title: 'API 키'});
        settings.bind('deepl-api-key', keyRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        deepl.add(keyRow);

        const general = new Adw.PreferencesGroup({title: '일반'});
        const searchRow = new Adw.EntryRow({title: '검색 URL (%s = 검색어)'});
        settings.bind('search-url', searchRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        general.add(searchRow);

        const lenRow = new Adw.SpinRow({
            title: '최대 선택 길이(글자)',
            adjustment: new Gtk.Adjustment({lower: 10, upper: 20000, step_increment: 100, value: 3000}),
        });
        settings.bind('max-length', lenRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        general.add(lenRow);

        page.add(deepl);
        page.add(general);
        window.add(page);
    }
}
