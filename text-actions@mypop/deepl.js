import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {log} from './log.js';

const FREE_URL = 'https://api-free.deepl.com/v2/translate';
const PRO_URL = 'https://api.deepl.com/v2/translate';
const CACHE_LIMIT = 100;

const STATUS_MESSAGES = {
    403: 'DeepL API 키가 올바르지 않습니다.',
    429: '요청이 너무 많습니다. 잠시 후 다시 시도하세요.',
    456: 'DeepL 월 사용량(쿼터)을 초과했습니다.',
};

export class DeepLClient {
    constructor(settings) {
        this._settings = settings;
        this._session = new Soup.Session({timeout: 15});
        this._cancellable = new Gio.Cancellable();
        this._cache = new Map();
    }

    destroy() {
        this._cancellable.cancel();
        this._session.abort();
        this._session = null;
        this._cache.clear();
    }

    async translate(text, targetLang = 'KO') {
        const key = this._settings.get_string('deepl-api-key').trim();
        if (!key)
            throw new Error('DeepL API 키가 없습니다. 확장 설정에서 입력하세요.');

        const cacheKey = `${targetLang}\n${text}`;
        if (this._cache.has(cacheKey))
            return this._cache.get(cacheKey);

        // Free-plan keys end with ":fx" and must use the api-free host.
        const url = key.endsWith(':fx') ? FREE_URL : PRO_URL;
        const msg = Soup.Message.new('POST', url);
        msg.request_headers.append('Authorization', `DeepL-Auth-Key ${key}`);
        const body = JSON.stringify({text: [text], target_lang: targetLang});
        msg.set_request_body_from_bytes('application/json',
            new GLib.Bytes(new TextEncoder().encode(body)));

        const bytes = await new Promise((resolve, reject) => {
            this._session.send_and_read_async(
                msg, GLib.PRIORITY_DEFAULT, this._cancellable, (session, res) => {
                    try {
                        resolve(session.send_and_read_finish(res));
                    } catch (e) {
                        reject(e);
                    }
                });
        });

        const status = msg.get_status();
        log('deepl http status', status);
        const payload = new TextDecoder().decode(bytes.get_data());
        if (status === Soup.Status.FORBIDDEN) {
            const hint = `입력된 키: ${key.length}자, ':fx'로 끝남: ${key.endsWith(':fx') ? '예' : '아니오'}` +
                ` / 서버: ${url.includes('api-free') ? 'Free' : 'Pro'}\n` +
                '(Free 키는 39자이며 ":fx"로 끝납니다. 설정에서 다시 붙여 넣어 보세요.)';
            throw new Error(`${STATUS_MESSAGES[403]}\n${hint}`);
        }
        if (status !== Soup.Status.OK)
            throw new Error(STATUS_MESSAGES[status] ?? `DeepL 오류 (HTTP ${status})`);

        const translated = JSON.parse(payload).translations?.[0]?.text;
        if (!translated)
            throw new Error('DeepL 응답을 해석할 수 없습니다.');

        const result = {text: translated};
        if (this._cache.size >= CACHE_LIMIT)
            this._cache.delete(this._cache.keys().next().value);
        this._cache.set(cacheKey, result);
        return result;
    }
}
