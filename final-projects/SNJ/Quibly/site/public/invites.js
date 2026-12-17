/* Workspace invite links, QR sharing, and an on-device camera scanner. */
(() => {
  const pendingKey = 'quiblyPendingInvite';
  const basePath = path => path.replace(/index\.html$/, '').replace(/\/$/, '');
  function parseCode(value) {
    const text = String(value || '').trim();
    if (/^[a-f0-9]{10}$/i.test(text)) return text.toUpperCase();
    try {
      const url = new URL(text);
      if (url.origin !== location.origin || basePath(url.pathname) !== basePath(location.pathname)) return null;
      const code = new URLSearchParams(url.hash.slice(1)).get('join');
      return /^[a-f0-9]{10}$/i.test(code || '') ? code.toUpperCase() : null;
    } catch { return null; }
  }
  function inviteLink(code) {
    const valid = parseCode(code);
    if (!valid) throw new Error('This workspace has an invalid invite code.');
    const url = new URL('./', location.href);
    url.hash = `join=${valid}`;
    return url.href;
  }
  function captureInvite() {
    const code = new URLSearchParams(location.hash.slice(1)).get('join');
    if (!code || !parseCode(code)) return false;
    sessionStorage.setItem(pendingKey, parseCode(code));
    history.replaceState(null, '', location.pathname + location.search);
    return true;
  }
  function takeInvite() {
    const code = parseCode(sessionStorage.getItem(pendingKey));
    sessionStorage.removeItem(pendingKey);
    return code;
  }
  captureInvite();
  window.addEventListener('hashchange', () => {
    if (captureInvite()) window.dispatchEvent(new Event('quibly:invite'));
  });

  let stream = null;
  let timer = null;
  let version = 0;
  let onScan = null;
  function stopCamera() {
    version++;
    clearTimeout(timer);
    timer = null;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    const video = document.querySelector('#qr-video');
    if (video) video.srcObject = null;
    const start = document.querySelector('#start-camera');
    if (start) { start.hidden = false; start.disabled = false; }
  }
  function setMethod(method) {
    stopCamera();
    document.querySelector('#join-code-panel').hidden = method !== 'code';
    document.querySelector('#join-scan-panel').hidden = method !== 'scan';
    document.querySelectorAll('[data-join-method]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.joinMethod === method));
    });
    document.querySelector('#workspace-error').textContent = '';
    document.querySelector('#qr-status').textContent = 'Point your camera at the workspace QR code.';
    document.querySelector('#invite-code').required = method === 'code';
    document.querySelector('#submit-workspace').hidden = method === 'scan';
  }
  async function startCamera() {
    stopCamera();
    const session = version;
    const status = document.querySelector('#qr-status');
    const start = document.querySelector('#start-camera');
    if (!navigator.mediaDevices?.getUserMedia || typeof jsQR !== 'function') {
      status.textContent = 'Scanning is unavailable here. Use Enter code, or scan the owner’s QR code with your phone’s Camera app.';
      return;
    }
    start.disabled = true;
    status.textContent = 'Allow camera access to scan a workspace QR code.';
    let acquired = null;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}}});
      if (session !== version) { acquired.getTracks().forEach(track => track.stop()); return; }
      stream = acquired;
      const video = document.querySelector('#qr-video');
      video.srcObject = stream;
      await video.play();
      if (session !== version) return;
      start.hidden = true;
      start.disabled = false;
      status.textContent = 'Scanning… keep the QR code inside the camera view.';
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', {willReadFrequently: true});
      function scan() {
        if (session !== version) return;
        try {
          if (video.readyState >= 2 && video.videoWidth) {
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQR(pixels.data, canvas.width, canvas.height, {inversionAttempts: 'dontInvert'});
            if (result) {
              const code = parseCode(result.data);
              if (code) { stopCamera(); onScan(code); return; }
              status.textContent = 'That QR code isn’t a workspace invite for this Quibly website. Try another.';
            }
          }
          timer = setTimeout(scan, 180);
        } catch {
          stopCamera();
          status.textContent = 'Could not read the camera. Try again or use Enter code.';
        }
      }
      scan();
    } catch (error) {
      if (session !== version) return;
      stopCamera();
      status.textContent = error.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow it in browser settings, or use Enter code.'
        : 'Could not open a camera. Try your phone’s Camera app or use Enter code.';
    }
  }
  function init(scanHandler) {
    onScan = scanHandler;
    document.querySelectorAll('[data-join-method]').forEach(button => button.addEventListener('click', () => setMethod(button.dataset.joinMethod)));
    document.querySelector('#start-camera').addEventListener('click', startCamera);
    document.querySelector('#workspace-dialog').addEventListener('close', stopCamera);
    document.querySelector('#workspace-dialog').addEventListener('cancel', stopCamera);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
    window.addEventListener('pagehide', stopCamera);
    document.querySelector('#close-share').addEventListener('click', () => document.querySelector('#share-dialog').close());
  }
  function showShare(workspace) {
    const link = inviteLink(workspace.code);
    document.querySelector('#share-title').textContent = `Invite people to ${workspace.name}`;
    document.querySelector('#share-code').textContent = workspace.code;
    document.querySelector('#share-link').value = link;
    const qr = qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    document.querySelector('#share-qr').innerHTML = qr.createSvgTag({cellSize: 5, margin: 20, scalable: true});
    const svg = document.querySelector('#share-qr svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Scan to join this workspace');
    document.querySelector('#share-dialog').showModal();
  }
  window.QuiblyInvites = {parseCode, inviteLink, takeInvite, stopCamera, setMethod, init, showShare};
})();
