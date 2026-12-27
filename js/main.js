/* ==========================================================================
   AU Event Planner & Fireworks — Interactive Scripts
   Responsive popover nav, Gallery filter & <dialog> lightbox,
   Accessible :user-invalid ARIA sync & WhatsApp booking inquiry builder
   ========================================================================== */

(() => {
  'use strict';

  /* 1. Responsive Site Navigation (inline when wide, native popover when narrow) */
  const initNavbar = () => {
    const header = document.querySelector('.site-header');
    const inner = header?.querySelector('.header-inner');
    const menu = header?.querySelector('#site-menu');
    if (!header || !inner || !menu) return;

    let lastHeaderWidth = 0;

    const measure = () => {
      const currentWidth = header.clientWidth;
      const isCurrentlyWide = header.classList.contains('is-wide');
      if (!isCurrentlyWide && currentWidth <= lastHeaderWidth) {
        return;
      }
      lastHeaderWidth = currentWidth;

      const wasOpen = !isCurrentlyWide && menu.matches?.(':popover-open');

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fits = inner.scrollWidth <= inner.clientWidth + 1;

      if (!fits) {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen && typeof menu.showPopover === 'function') {
          menu.showPopover();
        }
      }

      requestAnimationFrame(() => header.classList.remove('is-measuring'));
    };

    const ro = new ResizeObserver(() => measure());
    ro.observe(header);
    ro.observe(menu);

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        lastHeaderWidth = 0;
        measure();
      });
    }

    measure();
  };

  /* 2. Gallery Category Filter & Native <dialog> Lightbox */
  const initGallery = () => {
    const filterButtons = document.querySelectorAll('.filter-btn');
    const items = document.querySelectorAll('.gallery-item');
    const lightbox = document.getElementById('gallery-lightbox');

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const category = btn.dataset.filter;
        filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        items.forEach((item) => {
          const match = category === 'all' || item.dataset.category === category;
          item.hidden = !match;
        });
      });
    });

    if (!lightbox) return;

    const lbImg = lightbox.querySelector('.lightbox__img');
    const lbTitle = lightbox.querySelector('#lightbox-title');
    const lbCaption = lightbox.querySelector('.lightbox__caption');
    const closeBtn = lightbox.querySelector('.lightbox__close');

    items.forEach((item) => {
      item.addEventListener('click', () => {
        const img = item.querySelector('img');
        if (!img) return;
        lbImg.src = img.currentSrc || img.src;
        lbImg.alt = img.alt;
        lbTitle.textContent = item.dataset.title || img.alt;
        lbCaption.textContent = item.dataset.caption || '';
        lightbox.showModal();
      });
    });

    closeBtn?.addEventListener('click', () => lightbox.close());

    // Fallback light dismiss where closedby="any" is unsupported (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = lightbox.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      lightbox.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      lightbox.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) lightbox.close();
      });
    }
  };

  /* 3. Accessible Form Validation (:user-invalid + ARIA sync) & WhatsApp Inquiry */
  const initContactForm = () => {
    const form = document.getElementById('booking-form');
    if (!form) return;

    const statusEl = document.getElementById('form-status');

    // One polite live region for announcing errors after blur/change
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.classList.add('visually-hidden');
    document.body.append(announcer);
    let announceTimer;
    let announcedField;

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
        n.replaceWith(`${n.getAttribute('aria-label')}: `);
      });
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const error = document.getElementById(el.dataset.error);
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const dirtyState = new WeakMap();
    const flagged = new WeakSet();
    const announced = new WeakSet();

    const syncAria = (el, announce = false) => {
      if (!el.matches?.('input, select, textarea')) return;
      let invalid = false;

      if (supportsUserInvalid) {
        invalid = el.matches(':user-invalid');
      } else {
        const state = dirtyState.get(el);
        if (state?.hasInteracted && state?.hasBlurred) {
          invalid = !el.validity.valid;
          el.classList.toggle('user-invalid-fallback', invalid);
          el.classList.toggle('user-valid-fallback', !invalid);
        }
      }

      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    form.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

    form.addEventListener('blur', (e) => {
      if (!supportsUserInvalid && e.target.checkValidity) {
        const s = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
        s.hasBlurred = true;
        dirtyState.set(e.target, s);
      }
      syncAria(e.target, true);
    }, true);

    form.addEventListener('input', (e) => {
      if (!supportsUserInvalid && e.target.checkValidity) {
        const s = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
        s.hasInteracted = true;
        dirtyState.set(e.target, s);
      }
      if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
    });

    form.addEventListener('change', (e) => {
      if (!supportsUserInvalid && e.target.checkValidity) {
        const s = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
        s.hasInteracted = true;
        s.hasBlurred = true;
        dirtyState.set(e.target, s);
      }
      syncAria(e.target, true);
    }, true);

    form.addEventListener('invalid', (e) => {
      if (!supportsUserInvalid) {
        dirtyState.set(e.target, { hasInteracted: true, hasBlurred: true });
      }
      announced.add(e.target);
      syncAria(e.target);
    }, true);

    form.addEventListener('reset', () => {
      setTimeout(() => {
        [...form.elements].forEach((el) => {
          dirtyState.delete(el);
          el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          syncAria(el);
        });
        if (statusEl) statusEl.hidden = true;
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const phone = String(data.get('phone') || '').trim();
      const date = String(data.get('event-date') || '').trim();
      const location = String(data.get('location') || '').trim();
      const service = String(data.get('service') || '').trim();
      const details = String(data.get('details') || '').trim();
      const recipient = String(data.get('recipient') || '917000311417');

      const message = [
        `Hello AU Event Planner & Fireworks!`,
        ``,
        `I would like to inquire about an event booking:`,
        `• Name: ${name}`,
        `• Phone: ${phone}`,
        `• Event Date: ${date || 'To be decided'}`,
        `• Venue / Location: ${location}`,
        `• Service Required: ${service}`,
        details ? `• Details: ${details}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const whatsappUrl = `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;

      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = 'Thank you! Opening WhatsApp with your event inquiry details. If it does not open automatically, please tap the WhatsApp button below.';
      }

      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    });
  };

  /* 4. Current Year in Footer */
  const setYear = () => {
    const yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  };

  initNavbar();
  initGallery();
  initContactForm();
  setYear();
})();
