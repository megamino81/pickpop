import {openUri} from './uri.js';

const DICT_URL = 'https://en.dict.naver.com/#/search?query=';

export function createDictionaryAction() {
    return {
        id: 'dictionary',
        label: '사전',
        // Single word only.
        isAvailable: ctx => !/\s/.test(ctx.text) && ctx.text.length <= 40,
        run: ctx => openUri(DICT_URL + encodeURIComponent(ctx.text)),
    };
}
