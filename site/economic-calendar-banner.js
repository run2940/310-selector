(() => {
  const mount = document.getElementById('economic-calendar-banner');
  if (!mount) return;

  const calendarUrl = 'https://run2940.github.io/310us-economic-calendar/';
  const storageKey = '310-economic-calendar-v1';
  const minute = 60 * 1000;
  const refreshInterval = 30 * minute;
  const dateFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short',
  });

  const title = mount.querySelector('.calendar-banner-event');
  const countdown = mount.querySelector('.calendar-banner-days');
  const time = mount.querySelector('.calendar-banner-time');

  let cached;
  try {
    cached = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The banner still works when storage is unavailable.
  }
  let events = [];
  let lastAttempt = 0;
  let loading = false;
  let timer;
  const listeners = new AbortController();

  function setEvents(items) {
    events = items.flatMap(event => {
      if (!event || typeof event.title !== 'string' || !event.title.trim()
          || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)
          || !/^\d{2}:\d{2}$/.test(event.time)) return [];
      const at = Date.parse(`${event.date}T${event.time}:00+08:00`);
      return Number.isFinite(at) ? [{ ...event, at }] : [];
    }).sort((a, b) => a.at - b.at);
  }

  if (Array.isArray(cached?.events)) {
    setEvents(cached.events);
    if (Number.isFinite(cached.fetchedAt) && cached.fetchedAt <= Date.now()) {
      lastAttempt = cached.fetchedAt;
    }
  }

  function formatCountdown(remainingMs) {
    const minutes = Math.floor(remainingMs / minute);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    if (days > 0) return `還有 ${days} 天 ${hours} 小時`;
    if (hours > 0) return `還有 ${hours} 小時 ${minutes % 60} 分鐘`;
    return minutes > 0 ? `還有 ${minutes} 分鐘` : '不到 1 分鐘';
  }

  function update() {
    clearTimeout(timer);
    if (!mount.isConnected) {
      listeners.abort();
      return;
    }
    const now = Date.now();
    const next = events.find(event => event.at > now);
    const eventTitle = next ? `${next.star ? '★ ' : ''}${next.title}` : '查看美國重要數據公布日曆';
    const eventTime = next ? [
      `${dateFormat.format(next.at)} ${next.time}（台灣時間）`,
      next.session,
      next.estimated ? '預估日期' : '',
    ].filter(Boolean).join(' · ') : '';
    if (title.textContent !== eventTitle) title.textContent = eventTitle;
    if (time.textContent !== eventTime) time.textContent = eventTime;
    time.hidden = !next;

    const countdownText = next ? formatCountdown(next.at - now) : '';
    if (countdown.textContent !== countdownText) countdown.textContent = countdownText;
    countdown.hidden = !next;
    if (!loading && now - lastAttempt >= refreshInterval) {
      lastAttempt = now;
      loading = true;
      refresh();
    }
    const nextTick = next ? Math.min(next.at, now + minute) : Infinity;
    const nextRefresh = loading ? Infinity : lastAttempt + refreshInterval;
    const nextWake = Math.min(nextTick, nextRefresh);
    if (Number.isFinite(nextWake)) timer = setTimeout(update, nextWake - now);
  }

  async function refresh() {
    try {
      const response = await fetch(new URL('data.json', calendarUrl), {
        cache: 'no-cache',
        priority: 'low',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (!Array.isArray(payload.events)) return;
      setEvents(payload.events);
      lastAttempt = Date.now();
      localStorage.setItem(storageKey, JSON.stringify({ fetchedAt: lastAttempt, events: payload.events }));
    } catch {
      // Keep the last available events and the calendar link.
    } finally {
      loading = false;
      update();
    }
  }

  document.addEventListener('visibilitychange', update, { signal: listeners.signal });
  update();
})();
