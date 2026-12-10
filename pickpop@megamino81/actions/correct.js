// English grammar/style correction (DeepL Write).
// Shown only for multi-word text that is mostly Latin letters.
function looksEnglish(text) {
    if (!/\s/.test(text.trim()))
        return false;
    const letters = text.replace(/[^\p{L}]/gu, '');
    if (letters.length < 3)
        return false;
    const latin = letters.match(/[A-Za-z]/g)?.length ?? 0;
    return latin / letters.length > 0.8;
}

export function createCorrectAction(deepl) {
    return {
        id: 'correct',
        label: '교정',
        async: true,
        isAvailable: ctx => looksEnglish(ctx.text),
        run: async ctx => {
            const {text} = await deepl.rephrase(ctx.text);
            if (text.trim() === ctx.text.trim())
                return {text, note: '수정할 부분이 없습니다.'};
            return {text};
        },
    };
}
