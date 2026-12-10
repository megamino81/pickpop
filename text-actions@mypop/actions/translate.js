const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/g;

function isMostlyHangul(text) {
    const letters = text.replace(/[\s\d\p{P}]/gu, '');
    if (!letters)
        return false;
    return (letters.match(HANGUL)?.length ?? 0) / letters.length > 0.5;
}

export function createTranslateAction(deepl) {
    return {
        id: 'translate',
        label: '번역',
        async: true,
        // Target is fixed to KO, so hide it for text that is already Korean.
        isAvailable: ctx => !isMostlyHangul(ctx.text),
        run: async ctx => deepl.translate(ctx.text, 'KO'),
    };
}
