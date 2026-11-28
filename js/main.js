// Roegadyn Symphonic Ensemble — shared front-end behaviour

// ページ読み込み完了までローディング画面を表示する
(() => {
  const loader = document.querySelector('.site-loader');
  if (!loader) return;

  const MIN_VISIBLE_MS = 500;   // 一瞬だけ点滅するのを防ぐ最短表示時間
  const MAX_WAIT_MS = 10000;    // 画像が重い/失敗した場合の保険
  const startedAt = Date.now();
  let done = false;

  const hide = () => {
    if (done) return;
    done = true;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt));
    setTimeout(() => {
      loader.classList.add('is-hidden');
      document.body.classList.remove('is-loading');
      loader.addEventListener('transitionend', () => loader.remove(), { once: true });
    }, wait);
  };

  if (document.readyState === 'complete') {
    hide();
  } else {
    window.addEventListener('load', hide);
  }
  setTimeout(hide, MAX_WAIT_MS);
})();

document.addEventListener('DOMContentLoaded', () => {
  // Mobile nav toggle
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
    const closeNav = () => {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    };
    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', closeNav);
    });
    // メニューの外をタップ / Esc で閉じる
    document.addEventListener('click', event => {
      if (!nav.contains(event.target) && !toggle.contains(event.target)) closeNav();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeNav();
    });
  }

  // Reveal-on-scroll
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('is-visible'));
  }

  // Song metadata — keep the source as an explicit <br>-separated field.
  document.querySelectorAll('.song-row > div:first-child').forEach(details => {
    const source = details.querySelector('.song-row__meta:nth-of-type(3)');
    if (!source) return;

    const separatorIndex = source.textContent.indexOf('：');
    if (separatorIndex === -1) return;

    const label = source.textContent.slice(0, separatorIndex + 1);
    const value = source.textContent.slice(separatorIndex + 1).trim();
    source.classList.add('song-row__meta--source');
    source.replaceChildren(label, document.createElement('br'), value);
  });

  // Song metadata — split "label：value" into a two-line catalog treatment.
  document.querySelectorAll('.song-row__meta:not(.song-row__meta--source)').forEach(meta => {
    const separatorIndex = meta.textContent.indexOf('：');
    if (separatorIndex === -1) return;

    const label = document.createElement('span');
    label.className = 'song-row__meta-label';
    label.textContent = meta.textContent.slice(0, separatorIndex);

    const value = document.createElement('span');
    value.className = 'song-row__meta-value';
    value.textContent = meta.textContent.slice(separatorIndex + 1);

    if (label.textContent === '演奏時間' && value.textContent.startsWith('約')) {
      const approximate = document.createElement('span');
      approximate.className = 'song-row__duration-prefix';
      approximate.textContent = '約';
      value.replaceChildren(approximate, value.textContent.slice(1));
    }

    meta.replaceChildren(label, value);
  });

  // Song filter (songs.html only) — two independent tiers: type + formation
  const songRows = document.querySelectorAll('.song-row');
  const typeButtons = document.querySelectorAll('.filter-btn[data-filter-type]');
  const formationButtons = document.querySelectorAll('.filter-btn[data-filter-formation]');

  if (songRows.length && (typeButtons.length || formationButtons.length)) {
    let activeType = 'all';
    let activeFormation = 'all';

    const applyFilters = () => {
      songRows.forEach(row => {
        const types = (row.dataset.type || '').split(' ');
        const formations = (row.dataset.formation || '').split(' ');
        const typeMatch = activeType === 'all' || types.includes(activeType);
        const formationMatch = activeFormation === 'all' || formations.includes(activeFormation);
        row.style.display = (typeMatch && formationMatch) ? '' : 'none';
      });
    };

    typeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        typeButtons.forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        activeType = btn.dataset.filterType;
        applyFilters();
      });
    });

    formationButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        formationButtons.forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        activeFormation = btn.dataset.filterFormation;
        applyFilters();
      });
    });
  }

  // 検索タグの補足説明（?アイコン）— タップでも開閉できるように
  const helpButtons = document.querySelectorAll('.filter-help');
  if (helpButtons.length) {
    const closeAll = except => {
      helpButtons.forEach(btn => {
        if (btn === except) return;
        btn.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      });
    };

    // 説明の吹き出しが画面の左右にはみ出さないよう、横位置をずらす
    const EDGE_MARGIN = 10;
    const placeTips = () => {
      const viewport = document.documentElement.clientWidth;
      helpButtons.forEach(btn => {
        const tip = btn.querySelector('.filter-help__tip');
        if (!tip) return;
        btn.style.setProperty('--tip-shift', '0px');
        const rect = tip.getBoundingClientRect();
        let shift = 0;
        if (rect.right > viewport - EDGE_MARGIN) shift = viewport - EDGE_MARGIN - rect.right;
        else if (rect.left < EDGE_MARGIN) shift = EDGE_MARGIN - rect.left;
        btn.style.setProperty('--tip-shift', `${Math.round(shift)}px`);
      });
    };
    placeTips();
    window.addEventListener('resize', placeTips);
    window.addEventListener('load', placeTips);

    helpButtons.forEach(btn => {
      btn.addEventListener('click', event => {
        event.stopPropagation();
        const open = !btn.classList.contains('is-open');
        closeAll(btn);
        btn.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', String(open));
      });
    });

    document.addEventListener('click', () => closeAll(null));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeAll(null);
    });
  }
});
