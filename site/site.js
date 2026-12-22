// The download buttons point at the files of the newest release. Without an answer from GitHub they keep pointing
// at the release page, where the same files are.

const buttons = document.querySelectorAll('[data-download]');
if (buttons.length) {
  fetch('https://api.github.com/repos/RudolfTheOne/bullfinch/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(release => {
      if (!release?.assets) return;
      for (const b of buttons) {
        const file = release.assets.find(a => a.name.endsWith(`-${b.dataset.download}.zip`));
        if (file) b.href = file.browser_download_url;
      }
      const version = release.tag_name.replace(/^v/, '');
      document.querySelectorAll('[data-version]').forEach(el => { el.textContent = `Version ${version}`; });
    })
    .catch(() => {});
}
