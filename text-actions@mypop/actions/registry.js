import {createTranslateAction} from './translate.js';
import {createCorrectAction} from './correct.js';
import {createSearchAction} from './search.js';
import {createDictionaryAction} from './dictionary.js';
import {createCopyAction} from './copy.js';

/**
 * Action: {id, label, async?, isAvailable(ctx), run(ctx) -> {text}|void}
 * ctx:    {text, x, y}
 * result: {text, note?} - note is a small hint line shown above the text
 * Order here = order in the bar.
 */
export function createActions({settings, deepl}) {
    return [
        createTranslateAction(deepl),
        createCorrectAction(deepl),
        createSearchAction(settings),
        createDictionaryAction(),
        createCopyAction(),
    ];
}
