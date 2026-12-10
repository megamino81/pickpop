import St from 'gi://St';

export function createCopyAction() {
    return {
        id: 'copy',
        label: '복사',
        isAvailable: () => true,
        run: ctx => {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, ctx.text);
        },
    };
}
