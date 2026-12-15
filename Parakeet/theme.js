// Apply the stored preference before the stylesheets are loaded.
(function () {
    const key = 'moonshine-test-theme';
    let dark = false;
    try { dark = localStorage.getItem(key) === 'dark'; } catch {}
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('darkTheme');
        toggle.checked = dark;
        toggle.addEventListener('change', () => {
            document.documentElement.dataset.theme = toggle.checked ? 'dark' : 'light';
            try { localStorage.setItem(key, toggle.checked ? 'dark' : 'light'); } catch {}
        });
    });
})();
