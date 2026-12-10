// Diagnostic logging, off by default. Flip to true (or set to true temporarily)
// and watch: journalctl -f -o cat /usr/bin/gnome-shell | grep text-actions
// Logs never include selected text or the API key, only lengths/coordinates.
// Real errors still go through console.error regardless of this flag.
export const DEBUG = false;

export const log = (...args) => {
    if (DEBUG)
        console.log('[text-actions]', ...args);
};
