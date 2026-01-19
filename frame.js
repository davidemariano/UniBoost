(() => {
  'use strict';

  class DomFactory {
    constructor(doc = document) {
      this.doc = doc;
    }

    create(tagName, options = {}) {
      const element = this.doc.createElement(tagName);
      const {
        classes,
        attributes,
        properties,
        text
      } = options;

      if (classes) {
        const classList = Array.isArray(classes) ? classes : String(classes).split(/\s+/);
        element.className = classList.filter(Boolean).join(' ');
      }

      if (attributes) {
        Object.entries(attributes).forEach(([name, value]) => {
          if (value === null || value === undefined) {
            return;
          }
          element.setAttribute(name, value);
        });
      }

      if (properties) {
        Object.assign(element, properties);
      }

      if (text !== undefined && text !== null) {
        element.textContent = text;
      }

      return element;
    }

    append(parent, ...children) {
      children.filter(Boolean).forEach((child) => parent.appendChild(child));
    }

    clear(element) {
      while (element.firstChild) {
        element.removeChild(element.firstChild);
      }
    }
  }

  class HeadBuilder {
    constructor(doc, factory) {
      this.doc = doc;
      this.factory = factory;
    }

    build() {
      const head = this.doc.head;
      this.factory.clear(head);

      const charsetMeta = this.factory.create('meta', {
        attributes: { charset: 'UTF-8' }
      });

      const viewportMeta = this.factory.create('meta', {
        attributes: {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1.0'
        }
      });

      const title = this.factory.create('title', { text: 'UniReader' });

      const bootstrapStyles = this.factory.create('link', {
        attributes: {
          rel: 'stylesheet',
          href: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.7/dist/css/bootstrap.min.css',
          integrity: 'sha384-LN+7fdVzj6u52u30Kp6M/trliBMCMKTyK833zpbD+pXdCLuTusPj697FH4R/5mcr',
          crossorigin: 'anonymous'
        }
      });

      const bootstrapBundle = this.factory.create('script', {
        attributes: {
          src: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.7/dist/js/bootstrap.bundle.min.js',
          integrity: 'sha384-ndDqU0Gzau9qJ1lfW4pNLlhNTkCfHzAVBReH9diLvGRem5+R9g2FzA8ZGN954O5Q',
          crossorigin: 'anonymous'
        }
      });

      // const appScript = this.factory.create('script', {
      //   attributes: { src: 'script.js' },
      //   properties: { defer: true }
      // });

      const manualScript = this.factory.create('script', {
        attributes: { src: './manual_script.js' }
      });

      const stylesheet = this.factory.create('link', {
        attributes: {
          rel: 'stylesheet',
          href: 'style.css'
        }
      });

      this.factory.append(
        head,
        charsetMeta,
        viewportMeta,
        title,
        bootstrapStyles,
        bootstrapBundle,
        // appScript,
        manualScript,
        stylesheet
      );
    }
  }

  class HeaderComponent {
    constructor(factory) {
      this.factory = factory;
    }

    build() {
      const header = this.factory.create('header', {
        classes: ['bg-dark', 'container-fluid']
      });

      const row = this.factory.create('div', { classes: ['row'] });
      const nav = this.factory.create('nav', {
        classes: ['navbar', 'bg-dark'],
        attributes: { 'data-bs-theme': 'dark' }
      });
      const container = this.factory.create('div', {
        classes: ['container-fluid']
      });

      const brand = this.factory.create('a', {
        classes: ['navbar-brand'],
        text: 'UniReader'
      });

      const form = this.factory.create('form', {
        classes: ['d-flex'],
        attributes: { role: 'search' }
      });

      const input = this.factory.create('input', {
        classes: ['form-control', 'me-2'],
        attributes: {
          type: 'search',
          placeholder: 'Cerca lezione',
          'aria-label': 'Search'
        }
      });

      const button = this.factory.create('button', {
        classes: ['btn', 'btn-outline-success'],
        attributes: { type: 'submit' },
        text: 'Cerca'
      });

      this.factory.append(form, input, button);
      this.factory.append(container, brand, form);
      this.factory.append(nav, container);
      this.factory.append(row, nav);
      this.factory.append(header, row);

      return header;
    }
  }

  class IntroSection {
    constructor(factory) {
      this.factory = factory;
    }

    build() {
      const section = this.factory.create('section');
      const container = this.factory.create('div', {
        classes: ['container', 'mt-4']
      });
      const row = this.factory.create('div', { classes: ['row'] });
      const column = this.factory.create('div', { classes: ['col-12'] });

      const heading = this.factory.create('h1', { text: 'UniReader' });
      const lead = this.factory.create('p', {
        classes: ['lead'],
        text: 'Questa pagina dimostra la riproduzione automatica di un video in un iframe e l\'espansione di un accordion.'
      });

      this.factory.append(column, heading, lead);
      this.factory.append(row, column);
      this.factory.append(container, row);
      this.factory.append(section, container);

      return section;
    }
  }

  class VideoSection {
    constructor(factory) {
      this.factory = factory;
    }

    build() {
      const section = this.factory.create('section');
      const container = this.factory.create('div', {
        classes: ['container', 'mt-3'],
        attributes: { id: 'video-section' }
      });
      const row = this.factory.create('div', {
        classes: ['row', 'h-100']
      });

      const videoColumn = this.factory.create('div', {
        classes: ['col-12', 'col-md-10']
      });
      const videoRow = this.factory.create('div', {
        classes: [
          'row',
          'w-100',
          'h-100',
          'flex-column',
          'justify-content-center',
          'align-items-center'
        ]
      });
      const iframe = this.factory.create('iframe', {
        classes: ['w-100', 'h-100'],
        attributes: {
          id: 'player',
          src: window.location.href,
          frameborder: '0'
        }
      });

      const controlsColumn = this.factory.create('div', {
        classes: ['col-12', 'col-md-2']
      });
      const controlsRow = this.factory.create('div', {
        classes: [
          'row',
          'w-100',
          'h-100',
          'flex-column',
          'justify-content-center',
          'align-items-center'
        ]
      });

      const dashboardButton = this.factory.create('button', {
        classes: ['btn', 'btn-info', 'mb-2'],
        attributes: { id: 'link' },
        text: 'Accedi alla dashboard'
      });
      const autoButton = this.factory.create('button', {
        classes: ['btn', 'btn-success', 'mb-2'],
        attributes: { id: 'start' },
        text: 'Avvia procedura automatica'
      });
      const firstDivider = this.factory.create('hr');
      const expandButton = this.factory.create('button', {
        classes: ['btn', 'btn-primary', 'mb-2'],
        attributes: { id: 'expand' },
        text: 'Espandi lezioni',
      });
      expandButton.addEventListener('click', () => {
        console.log("Clicked expand lessons");
        console.log(typeof window.closeAllLessons);
        if (typeof window.closeAllLessons === 'function') {
          window.closeAllLessons();
        }
        if (typeof window.getAllLessons === 'function') {
          window.getAllLessons();
        }
      });
      const autoplayButton = this.factory.create('button', {
        classes: ['btn', 'btn-primary', 'mb-2'],
        attributes: { id: 'start_lessons' },
        text: 'Avvia riproduzione automatica'
      });
      const saveSessionButton = this.factory.create('button', {
        classes: ['btn', 'btn-secondary', 'mb-2'],
        attributes: { id: 'save_session' },
        text: 'Memorizza l\'ultima sessione'
      });
      const secondDivider = this.factory.create('hr');
      const saveVideosButton = this.factory.create('button', {
        classes: ['btn', 'btn-dark', 'mb-2'],
        attributes: { id: 'save_videos' },
        text: 'Salva video'
      });
      const saveDocsButton = this.factory.create('button', {
        classes: ['btn', 'btn-dark', 'mb-2'],
        attributes: { id: 'save_docs' },
        text: 'Salva slides'
      });

      this.factory.append(videoRow, iframe);
      this.factory.append(videoColumn, videoRow);

      this.factory.append(
        controlsRow,
        dashboardButton,
        autoButton,
        firstDivider,
        expandButton,
        autoplayButton,
        saveSessionButton,
        secondDivider,
        saveVideosButton,
        saveDocsButton
      );
      this.factory.append(controlsColumn, controlsRow);

      this.factory.append(row, videoColumn, controlsColumn);
      this.factory.append(container, row);
      this.factory.append(section, container);

      return section;
    }
  }

  class BodyBuilder {
    constructor(doc, factory) {
      this.doc = doc;
      this.factory = factory;
      this.header = new HeaderComponent(factory);
      this.introSection = new IntroSection(factory);
      this.videoSection = new VideoSection(factory);
    }

    build() {
      const body = this.doc.body;
      this.factory.clear(body);

      this.factory.append(
        body,
        this.header.build(),
        this.introSection.build(),
        this.videoSection.build()
      );
    }
  }

  class PageBuilder {
    constructor(doc = document) {
      this.doc = doc;
      this.factory = new DomFactory(doc);
      this.headBuilder = new HeadBuilder(doc, this.factory);
      this.bodyBuilder = new BodyBuilder(doc, this.factory);
    }

    build() {
      this.headBuilder.build();
      this.bodyBuilder.build();
    }
  }

  const run = () => {
    const builder = new PageBuilder(document);
    builder.build();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
})();
