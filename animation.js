document.addEventListener('DOMContentLoaded', () => {
  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const observeOnce = (elements, callback, options) => {
    if (!elements.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      elements.forEach(callback);
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        callback(entry.target);
        observer.unobserve(entry.target);
      });
    }, options);

    elements.forEach((element) => observer.observe(element));
  };

  const setStagger = (elements, interval = 150) => {
    elements.forEach((element, index) => {
      const delay = prefersReducedMotion ? 0 : index * interval;

      element.style.transitionDelay = `${delay}ms`;
      element.dataset.animationDelay = String(delay);
    });
  };

  /* ==================================================
     Vertical Line Reveal

     Initialize this independently and early so unrelated animation
     setup cannot prevent the line observer from registering.
     ================================================== */

  const verticalLines = document.querySelectorAll('.v-line');

  if (verticalLines.length) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      verticalLines.forEach((line) => line.classList.add('is-visible'));
    } else {
      const verticalLineObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;

            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.1 }
      );

      verticalLines.forEach((line) => verticalLineObserver.observe(line));
    }
  }

  /* ==================================================
     Number Counters
     ================================================== */

  const animateCounter = (counter) => {
    if (counter.dataset.counterStarted === 'true') return;

    const originalText = counter.textContent.trim();

    // Fractions such as 24/7 should remain unchanged.
    if (originalText.includes('/')) {
      counter.dataset.counterStarted = 'true';
      return;
    }

    const match = originalText.match(/^([\d,.]+)(.*)$/);
    if (!match) return;

    const numberText = match[1];
    const suffix = match[2] || '';
    const target = Number.parseFloat(numberText.replace(/,/g, ''));

    if (Number.isNaN(target)) return;

    counter.dataset.counterStarted = 'true';

    if (prefersReducedMotion) return;

    const decimalPosition = numberText.indexOf('.');
    const decimals = decimalPosition === -1
      ? 0
      : numberText.length - decimalPosition - 1;
    const usesCommas = numberText.includes(',');
    const duration = 1100;
    const startTime = performance.now();

    const formatValue = (value) => {
      const formatted = value.toFixed(decimals);

      if (!usesCommas) return formatted;

      const [integer, decimal] = formatted.split('.');
      const localizedInteger = Number(integer).toLocaleString('en-US');

      return decimal === undefined
        ? localizedInteger
        : `${localizedInteger}.${decimal}`;
    };

    const updateCounter = (currentTime) => {
      const progress = Math.min((currentTime - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);

      counter.textContent = `${formatValue(target * easedProgress)}${suffix}`;

      if (progress < 1) {
        window.requestAnimationFrame(updateCounter);
      } else {
        counter.textContent = originalText;
      }
    };

    window.requestAnimationFrame(updateCounter);
  };

  const startCounters = (element) => {
    const counters = new Set(element.querySelectorAll('.number-counter'));

    if (element.classList.contains('number-counter')) {
      counters.add(element);
    }

    counters.forEach(animateCounter);
  };

  const startNestedCountersAfterDelay = (element) => {
    const delay = Number(element.dataset.animationDelay || 0);

    if (delay > 0) {
      window.setTimeout(() => startCounters(element), delay);
    } else {
      startCounters(element);
    }
  };

  /* ==================================================
     Fade In
     ================================================== */

  // Stagger only the elements that enter the viewport together, and cap
  // the delay, so items deep in a long section don't wait seconds to appear.
  // The stagger restarts for each .fade-section, so a section that enters
  // in the same batch as the one above it (e.g. the first section under the
  // hero on load) still reveals its items one by one instead of all at the cap.
  // Within a section, items go in reading order: top to bottom, and left to
  // right across a row, so a split section runs top left, then the right
  // column, then down the left column.
  // A .reveal-up inside a .fade-section but not in a .reveal-up-group joins
  // the same sequence, so a split image takes its turn with the text.
  const FADE_STAGGER = 150;
  const FADE_MAX_DELAY = 600;
  const ROW_TOLERANCE = 32; // px; covers the 24px fade-in start offset

  const isSequencedReveal = (element) =>
    element.classList.contains('reveal-up') &&
    !element.closest('.reveal-up-group');

  const fadeElements = Array.from(
    new Set([
      ...document.querySelectorAll('.fade-section .fade-in'),
      ...Array.from(
        document.querySelectorAll('.fade-section .reveal-up')
      ).filter(isSequencedReveal)
    ])
  );

  const revealFade = (element, delay) => {
    element.style.transitionDelay = `${delay}ms`;
    // Quote text takes its word timing from its card, not the sequence.
    if (!element.classList.contains('word-fade-target')) {
      element.style.setProperty('--fade-delay', `${delay}ms`);
    }
    element.dataset.animationDelay = String(delay);
    if (element.classList.contains('fade-in')) {
      element.classList.add('fade-in-active');
    }
    if (isSequencedReveal(element)) {
      element.classList.add('reveal-up-active');
    }
    startNestedCountersAfterDelay(element);
  };

  const byDocumentOrder = (a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

  const byReadingOrder = (a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    if (Math.abs(ra.top - rb.top) > ROW_TOLERANCE) return ra.top - rb.top;
    if (ra.left !== rb.left) return ra.left - rb.left;
    return byDocumentOrder(a, b);
  };

  if (fadeElements.length) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      fadeElements.forEach((element) => revealFade(element, 0));
    } else {
      // A .reveal-up starts fully clipped, which the observer reads as not
      // visible, so it's watched through its parent instead.
      const watchTargets = new Map();
      fadeElements.forEach((element) => {
        const target = isSequencedReveal(element)
          ? element.parentElement
          : element;
        if (!watchTargets.has(target)) watchTargets.set(target, []);
        watchTargets.get(target).push(element);
      });

      const fadeObserver = new IntersectionObserver(
        (entries) => {
          const sectionIndex = new Map();
          entries
            .filter((entry) => entry.isIntersecting)
            .flatMap((entry) => {
              fadeObserver.unobserve(entry.target);
              return watchTargets.get(entry.target) || [];
            })
            .sort(byReadingOrder)
            .forEach((element) => {
              const section = element.closest('.fade-section');
              const index = sectionIndex.get(section) || 0;
              sectionIndex.set(section, index + 1);
              revealFade(
                element,
                Math.min(index * FADE_STAGGER, FADE_MAX_DELAY)
              );
            });
        },
        {
          threshold: 0.05,
          rootMargin: '0px 0px 100px 0px'
        }
      );

      watchTargets.forEach((_, target) => fadeObserver.observe(target));
    }
  }

  /* ==================================================
     Focus In
     ================================================== */

  const focusElements = Array.from(document.querySelectorAll('.focus-in'));

  // Restart the stagger for each parent instead of increasing it page-wide.
  const focusGroups = new Map();

  focusElements.forEach((element) => {
    const group = element.parentElement;

    if (!focusGroups.has(group)) focusGroups.set(group, []);
    focusGroups.get(group).push(element);
  });

  focusGroups.forEach((elements) => setStagger(elements));

  observeOnce(
    focusElements,
    (element) => {
      element.classList.add('focus-in-active');
      startNestedCountersAfterDelay(element);
    },
    {
      threshold: 0.15,
      rootMargin: '0px 0px 60px 0px'
    }
  );

  /* ==================================================
     Standalone Number Counters
     ================================================== */

  const standaloneCounters = Array.from(
    document.querySelectorAll('.number-counter')
  ).filter(
    (counter) => !counter.closest('.fade-in, .focus-in')
  );

  observeOnce(standaloneCounters, animateCounter, { threshold: 0.35 });

  /* ==================================================
     Character Fade
     ================================================== */

  const characterFadeElements = Array.from(
    document.querySelectorAll('.character-fade')
  );

  characterFadeElements.forEach((element) => {
    if (element.dataset.characterFadeInitialized === 'true') return;

    element.dataset.characterFadeInitialized = 'true';

    const words = element.textContent.trim().replace(/\s+/g, ' ').split(' ');
    const fragment = document.createDocumentFragment();
    let characterIndex = 0;

    words.forEach((word) => {
      const wordElement = document.createElement('span');
      wordElement.className = 'character-fade-word';

      Array.from(word).forEach((character) => {
        const characterElement = document.createElement('span');

        characterElement.className = 'character-fade-char';
        characterElement.style.setProperty(
          '--character-index',
          String(characterIndex)
        );
        characterElement.textContent = character;

        wordElement.appendChild(characterElement);
        characterIndex += 1;
      });

      fragment.appendChild(wordElement);
    });

    element.replaceChildren(fragment);
  });

  observeOnce(
    characterFadeElements,
    (element) => element.classList.add('character-fade-active'),
    {
      threshold: 0.05,
      rootMargin: '0px 0px 100px 0px'
    }
  );

  /* ==================================================
     Word Fade

     Hero titles (.heading-1-v2) and the quote card (.quote-card)
     fade in word by word. Opacity only: nothing slides.

     Each word is wrapped in a .word-fade-item span and numbered
     (--word-index) so the CSS can stagger it. Real spaces are kept,
     so the heading text reads exactly the same to search engines
     and screen readers. A child element such as the gold
     .highlight-last-word fades as one piece, so its gradient and
     glint stay intact.

     core.js adds .highlight-last-word later (on Webflow ready) by
     replacing the heading's text. A MutationObserver spots that
     and splits the words again, so the two never fight.
     ================================================== */

  const WORD_FADE_GAP = 3; // extra steps between the quote and its attribution

  const isWordFadeSplit = (element) =>
    element.querySelector(':scope > .word-fade-item') !== null;

  const splitWords = (element, startIndex) => {
    let index = startIndex;
    const fragment = document.createDocumentFragment();

    Array.from(element.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        node.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            fragment.appendChild(document.createTextNode(part));
            return;
          }
          const word = document.createElement('span');
          word.className = 'word-fade-item';
          word.style.setProperty('--word-index', String(index));
          word.textContent = part;
          fragment.appendChild(word);
          index += 1;
        });
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'BR') {
        node.classList.add('word-fade-item');
        node.style.setProperty('--word-index', String(index));
        index += 1;
      }

      fragment.appendChild(node);
    });

    element.replaceChildren(fragment);
    return index;
  };

  // host: the element whose visibility starts the fade.
  // targets: the text elements inside it, split in order.
  // isReady: returns true once the host has been revealed.
  const setupWordFade = (host, targets, isReady) => {
    const split = () => {
      let index = 0;
      targets.forEach((target, i) => {
        if (i > 0) index += WORD_FADE_GAP;
        index = splitWords(target, index);
      });
      host.classList.add('word-fade-host');
    };

    const play = () => {
      if (!isReady() || host.classList.contains('word-fade-play')) return;
      // Two frames so the hidden words render before they fade in.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => host.classList.add('word-fade-play'))
      );
    };

    split();

    const mutationObserver = new MutationObserver((mutations) => {
      const textReplaced = mutations.some(
        (mutation) =>
          mutation.type === 'childList' &&
          targets.includes(mutation.target) &&
          !isWordFadeSplit(mutation.target)
      );

      if (textReplaced) {
        host.classList.remove('word-fade-play');
        split();
      }

      play();
    });

    // One observe() call per element: a second call on the same
    // element would replace the first one's options.
    targets
      .filter((target) => target !== host)
      .forEach((target) =>
        mutationObserver.observe(target, { childList: true })
      );
    mutationObserver.observe(host, {
      childList: targets.includes(host),
      attributes: true,
      attributeFilter: ['class']
    });

    host.wordFadePlay = play;
    play();
  };

  // Hero titles
  const HIGHLIGHT_WAIT = 1500; // ms; most a heading waits for core.js's gold word

  document.querySelectorAll('.heading-1-v2').forEach((heading) => {
    if (heading.closest('.character-fade, .quote-card')) return;

    // A heading that core.js will give a gold last word waits for it,
    // so the fade doesn't restart partway through. If core.js never
    // runs, the fade starts anyway after HIGHLIGHT_WAIT.
    let highlightWaitOver = !heading.matches(
      '[data-highlight-last-word], [data-highlight-word]'
    );
    const highlightReady = () =>
      highlightWaitOver ||
      heading.querySelector('.highlight-last-word') !== null;

    if (!highlightWaitOver) {
      window.setTimeout(() => {
        highlightWaitOver = true;
        if (heading.wordFadePlay) heading.wordFadePlay();
      }, HIGHLIGHT_WAIT);
    }

    // In the fade sequence: start when the sequence reveals it.
    if (heading.matches('.fade-section .fade-in')) {
      setupWordFade(heading, [heading], () =>
        heading.classList.contains('fade-in-active') && highlightReady()
      );
      return;
    }

    // Anywhere else: start when it scrolls into view.
    setupWordFade(heading, [heading], () =>
      heading.dataset.wordFadeSeen === 'true' && highlightReady()
    );
    observeOnce(
      [heading],
      (element) => {
        element.dataset.wordFadeSeen = 'true';
        element.wordFadePlay();
      },
      { threshold: 0.05, rootMargin: '0px 0px 100px 0px' }
    );
  });

  // Quote card: the card fades in, then the quote and attribution words.
  // Works with .quote-card, and with any card that holds a .quote-text
  // (the Webflow build: .quote-text + .quote-attribution in a dark card).
  const QUOTE_TEXT = '.quote-card-text, .quote-card-cite, .quote-text, .quote-attribution';

  const quoteCards = Array.from(
    new Set([
      ...document.querySelectorAll('.quote-card'),
      ...Array.from(document.querySelectorAll('.quote-text')).map(
        (text) => text.parentElement
      )
    ])
  );

  quoteCards.forEach((card) => {
    const targets = Array.from(card.querySelectorAll(QUOTE_TEXT));
    targets.forEach((target) => target.classList.add('word-fade-target'));
    if (!targets.length) return;
    setupWordFade(card, targets, () =>
      card.classList.contains('quote-card-active')
    );
  });

  observeOnce(
    quoteCards,
    (card) => card.classList.add('quote-card-active'),
    { threshold: 0.25 }
  );

  /* ==================================================
     Mask Reveal Up
     ================================================== */

  const revealGroups = Array.from(
    document.querySelectorAll('.reveal-up-group')
  );

  revealGroups.forEach((group) => {
    setStagger(Array.from(group.querySelectorAll('.reveal-up')));
  });

  observeOnce(
    revealGroups,
    (group) => {
      group.querySelectorAll('.reveal-up').forEach((element) => {
        element.classList.add('reveal-up-active');
      });
    },
    {
      threshold: 0.15,
      rootMargin: '0px 0px 60px 0px'
    }
  );

  /* ==================================================
     Smooth Sticky Columns
     ================================================== */

  const stickySections = Array.from(
    document.querySelectorAll('.js-sticky-section')
  );

  if (!stickySections.length) return;

  const desktopQuery = window.matchMedia('(min-width: 992px)');
  const stickyStates = new Map();
  let animationFrame = null;
  let previousTime = performance.now();

  stickySections.forEach((section) => {
    const column = section.querySelector('.js-sticky-left');

    if (!column) return;

    stickyStates.set(section, {
      column,
      current: 0,
      target: 0
    });
  });

  const calculateStickyTargets = () => {
    stickyStates.forEach((state, section) => {
      if (!desktopQuery.matches) {
        state.current = 0;
        state.target = 0;
        state.column.style.transform = '';
        state.column.style.willChange = '';
        return;
      }

      const offset = Number.parseFloat(section.dataset.stickyOffset || '120');
      const maximumTravel = Math.max(
        section.offsetHeight - state.column.offsetHeight,
        0
      );
      const requestedTravel = offset - section.getBoundingClientRect().top;

      state.target = Math.min(Math.max(requestedTravel, 0), maximumTravel);
    });
  };

  const renderStickyColumn = (state) => {
    state.column.style.transform = `translate3d(0, ${state.current.toFixed(2)}px, 0)`;
  };

  const animateStickyColumns = (currentTime) => {
    const elapsed = Math.min(currentTime - previousTime, 64);
    const smoothing = prefersReducedMotion
      ? 1
      : 1 - Math.exp(-0.018 * elapsed);
    let stillAnimating = false;

    previousTime = currentTime;

    stickyStates.forEach((state) => {
      if (!desktopQuery.matches) return;

      const difference = state.target - state.current;

      if (Math.abs(difference) > 0.1) {
        state.current += difference * smoothing;
        stillAnimating = true;
      } else {
        state.current = state.target;
      }

      state.column.style.willChange = 'transform';
      renderStickyColumn(state);
    });

    if (stillAnimating) {
      animationFrame = window.requestAnimationFrame(animateStickyColumns);
    } else {
      stickyStates.forEach((state) => {
        state.column.style.willChange = '';
      });
      animationFrame = null;
    }
  };

  const requestStickyUpdate = () => {
    calculateStickyTargets();

    if (animationFrame !== null) return;

    previousTime = performance.now();
    animationFrame = window.requestAnimationFrame(animateStickyColumns);
  };

  window.addEventListener('scroll', requestStickyUpdate, { passive: true });
  window.addEventListener('resize', requestStickyUpdate);
  desktopQuery.addEventListener('change', requestStickyUpdate);

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(requestStickyUpdate);

    stickyStates.forEach((state, section) => {
      resizeObserver.observe(section);
      resizeObserver.observe(state.column);
    });
  }

  calculateStickyTargets();

  stickyStates.forEach((state) => {
    state.current = state.target;
    renderStickyColumn(state);
  });
});

/* Hero image parallax. Load with animation.css.
   Container: .hero-parallax; direct child image: .hero-parallax-img.
   Text and buttons remain in normal flow above the image. */
(() => {
  'use strict';

  function initHeroImageParallax() {
    const heroes = Array.from(document.querySelectorAll('.hero-parallax'))
      .filter(container => !container.hasAttribute('data-hero-parallax-ready'))
      .map(container => ({
        container,
        image: container.querySelector(':scope > .hero-parallax-img')
      }))
      .filter(hero => hero.image);

    if (!heroes.length) return;
    heroes.forEach(({ container }) => {
      container.setAttribute('data-hero-parallax-ready', '');
    });

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = null;

    function update() {
      frame = null;
      const viewportHeight = window.innerHeight;
      // Read layout before writing transforms.
      const positions = heroes.map(({ container, image }) => {
        if (reducedMotion.matches) return { container, image, offset: 0, opacity: 1, overlay: 0 };
        const rect = container.getBoundingClientRect();
        if (!rect.height || !viewportHeight) return null;
        const progress = Math.max(0, Math.min(1,
          (viewportHeight - rect.top) / (viewportHeight + rect.height)
        ));
        // Fade in over the bottom quarter of the viewport, then darken
        // once the container top crosses the top-quarter threshold.
        const clamp = value => Math.max(0, Math.min(1, value));
        const smooth = value => value * value * (3 - 2 * value);
        const fadeIn = smooth(clamp((viewportHeight - rect.top) / (viewportHeight * 0.25)));
        const darken = 1 - smooth(clamp(rect.top / (viewportHeight * 0.25)));
        // Match the image's 30% overscan at both edges.
        return {
          container,
          image,
          offset: (progress * 2 - 1) * rect.height * 0.3,
          opacity: fadeIn,
          overlay: darken * 0.7
        };
      });

      positions.forEach(position => {
        if (!position) return;
        position.container.style.setProperty('--hero-overlay-opacity', String(position.overlay));
        position.image.style.opacity = String(position.opacity);
        position.image.style.transform = reducedMotion.matches
          ? 'none'
          : `translate3d(0, ${position.offset}px, 0)`;
      });
    }

    function scheduleUpdate() {
      if (frame === null) frame = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('pageshow', scheduleUpdate);
    reducedMotion.addEventListener('change', scheduleUpdate);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(scheduleUpdate);
      heroes.forEach(({ container }) => observer.observe(container));
    }

    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHeroImageParallax, { once: true });
  } else {
    initHeroImageParallax();
  }
})();
