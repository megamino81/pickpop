import {openUri} from './uri.js';

export function createSearchAction(settings) {
    return {
        id: 'search',
        label: '검색',
        isAvailable: () => true,
        run: ctx => {
            const template = settings.get_string('search-url');
            const query = encodeURIComponent(ctx.text.slice(0, 200));
            openUri(template.replace('%s', query));
        },
    };
}
