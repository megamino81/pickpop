import {createTranslateAction} from './translate.js';
import {createSearchAction} from './search.js';
import {createDictionaryAction} from './dictionary.js';
import {createCopyAction} from './copy.js';

/**
 * Action: {id, label, async?, isAvailable(ctx), run(ctx) -> {text}|void}
 * ctx:    {text, x, y}
 * Order here = order in the bar.
 */
export function createActions({settings, deepl}) {
    return [
        createTranslateAction(deepl),
        createSearchAction(settings),
        createDictionaryAction(),
        createCopyAction(),
    ];
}
