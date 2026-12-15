// Apply the saved theme before stylesheets load, avoiding a flash of the wrong theme.
(function () {

    // Shared localStorage key: all LocalASR pages remember the same preference.
    const key = 'moonshine-test-theme';
    let dark = false;

    // Storage may be disabled; use the light theme by default in that case.
    try { dark = localStorage.getItem(key) === 'dark'; } catch {}
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';

    // Once the page exists, synchronize the switch with the saved preference.
    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('darkTheme');
        toggle.checked = dark;

        // Update the CSS theme and persist the choice whenever the switch changes.
        toggle.addEventListener('change', () => {
            document.documentElement.dataset.theme = toggle.checked ? 'dark' : 'light';
            try { localStorage.setItem(key, toggle.checked ? 'dark' : 'light'); } catch {}
        });
    });
})();
