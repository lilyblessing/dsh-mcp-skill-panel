export const NS = 'runtime-inventory'

/** 面板专用样式：只用宿主主题变量，明暗主题由宿主切换时自动跟随。 */
export const PANEL_CSS = `
.ri-shell {
  --ri-blue: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4d6bfe));
  --ri-surface: var(--dsw-alias-bg-layer-1);
  --ri-subtle: color-mix(in srgb, var(--dsw-alias-label-primary) 3.6%, transparent);
  --ri-line: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  --ri-line-strong: color-mix(in srgb, var(--dsw-alias-label-primary) 15%, transparent);
  --ri-muted: var(--dsw-alias-label-tertiary);
  --ri-shadow: var(--dsw-shadow-lv1, 0 1px 2px rgba(0,0,0,.05));
  display: flex; flex-direction: column; gap: 16px; max-width: 800px; padding: 2px; color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, inherit); -webkit-font-smoothing: antialiased;
}
.ri-shell *, .ri-shell *::before, .ri-shell *::after { box-sizing: border-box; }
.ri-shell button { font-family: inherit; }
.ri-shell button:focus-visible, .ri-shell summary:focus-visible, .ri-shell input:focus-visible { outline: 2px solid var(--ri-blue); outline-offset: 2px; }
.ri-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-top: 2px; }
.ri-heading { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.ri-title { margin: 0; font-size: 22px; line-height: 28px; font-weight: 650; letter-spacing: -.02em; }
.ri-headline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ri-liveChip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 999px; font-size: 11px; font-weight: 600; color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 82%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.ri-liveChip i { width: 6px; height: 6px; border-radius: 99px; background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.ri-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; margin: 0; font-size: 12px; line-height: 18px; color: var(--ri-muted); }
.ri-meta b { color: var(--dsw-alias-label-secondary); font-weight: 550; }
.ri-meta code { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.ri-actions { display: flex; align-items: center; gap: 8px; flex: none; }
.ri-btn { appearance: none; height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 550; line-height: 1; cursor: pointer; white-space: nowrap; transition: background .16s ease, border-color .16s ease, color .16s ease, transform .16s ease; }
.ri-btn:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--ri-surface)); color: var(--dsw-alias-label-primary); border-color: var(--ri-line-strong); }
.ri-btn:active { transform: translateY(1px); }
.ri-btn--primary { background: var(--dsw-alias-button-primary-fill, var(--ri-blue)); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #fff); box-shadow: 0 1px 2px color-mix(in srgb, var(--ri-blue) 22%, transparent); }
.ri-btn--primary:hover { background: var(--dsw-alias-button-primary-hover, var(--ri-blue)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-on-color, #fff)); border-color: transparent; }
.ri-btnGlyph { font-size: 15px; font-weight: 400; line-height: 1; margin-top: -1px; }
.ri-tabs { display: inline-flex; align-self: flex-start; align-items: center; gap: 3px; padding: 4px; border-radius: 12px; background: var(--ri-subtle); }
.ri-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); height: 30px; padding: 0 15px; border-radius: 9px; font-size: 12px; font-weight: 550; cursor: pointer; transition: all .16s ease; }
.ri-tab:hover { color: var(--dsw-alias-label-primary); }
.ri-guidance { display: flex; align-items: flex-start; gap: 8px; padding: 8px 11px; border-radius: 10px; background: color-mix(in srgb, var(--ri-blue) 6%, transparent); border: 1px solid color-mix(in srgb, var(--ri-blue) 15%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 17px; }
.ri-guidanceIcon { flex: none; width: 16px; height: 16px; margin-top: .5px; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--ri-blue) 14%, transparent); color: var(--ri-blue); font-size: 10px; font-weight: 700; font-style: normal; }
.ri-tab[aria-selected='true'] { color: var(--dsw-alias-label-primary); background: var(--ri-surface); box-shadow: var(--ri-shadow); font-weight: 650; }
.ri-alert { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, transparent); }
.ri-alert--severe { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent); }
.ri-alert button { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 12px; padding: 2px 6px; }
.ri-overview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ri-metric { position: relative; display: flex; flex-direction: column; gap: 9px; min-width: 0; padding: 13px 14px 12px; border-radius: 14px; background: var(--ri-subtle); border: 1px solid var(--ri-line); overflow: hidden; }
.ri-metric--accent { background: color-mix(in srgb, var(--ri-blue) 7%, transparent); border-color: color-mix(in srgb, var(--ri-blue) 17%, transparent); }
.ri-metricTop { display: flex; align-items: center; gap: 6px; color: var(--ri-muted); font-size: 11px; font-weight: 550; letter-spacing: .02em; }
.ri-metricTop i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .8; }
.ri-metric--accent .ri-metricTop { color: var(--ri-blue); }
.ri-metricValue { display: flex; align-items: baseline; gap: 5px; font-size: 24px; line-height: 26px; font-weight: 650; letter-spacing: -.03em; color: var(--dsw-alias-label-primary); }
.ri-metricValue small { font-size: 12px; font-weight: 450; letter-spacing: 0; color: var(--ri-muted); }
.ri-metricFoot { font-size: 11px; line-height: 16px; color: var(--ri-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ri-feature { position: relative; display: flex; align-items: flex-start; gap: 13px; padding: 15px 16px; border-radius: 16px; background: linear-gradient(135deg, color-mix(in srgb, var(--ri-blue) 8%, var(--ri-surface)), var(--ri-surface) 58%); border: 1px solid color-mix(in srgb, var(--ri-blue) 20%, var(--ri-line)); }
.ri-featureIcon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: 11px; background: color-mix(in srgb, var(--ri-blue) 12%, transparent); color: var(--ri-blue); font-size: 18px; line-height: 1; }
.ri-featureBody { flex: 1; min-width: 0; }
.ri-featureHead { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-height: 24px; }
.ri-featureTitle { margin: 0; font-size: 14px; line-height: 22px; font-weight: 650; letter-spacing: -.01em; }
.ri-featureDesc { margin: 3px 0 0; font-size: 12px; line-height: 19px; color: var(--dsw-alias-label-secondary); }
.ri-switch { appearance: none; flex: none; width: 38px; height: 22px; margin-top: 1px; padding: 2px; border-radius: 999px; border: 0; background: color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); cursor: pointer; transition: background .2s ease; }
.ri-switch span { display: block; width: 18px; height: 18px; border-radius: 50%; background: var(--dsw-alias-switch-thumb, var(--dsw-alias-bg-layer-1)); box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .2s cubic-bezier(.2,.8,.2,1); }
.ri-switch[aria-checked='true'] { background: var(--ri-blue); }
.ri-switch[aria-checked='true'] span { transform: translateX(16px); }
.ri-switch:disabled { opacity: .55; cursor: progress; }
.ri-choice { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 11px; }
.ri-choiceLabel { font-size: 12px; font-weight: 550; color: var(--dsw-alias-label-secondary); }
.ri-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.ri-segBtn { appearance: none; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-tertiary); padding: 4px 10px; font-size: 11px; font-weight: 550; line-height: 16px; cursor: pointer; white-space: nowrap; transition: all .16s ease; }
.ri-segBtn:hover { color: var(--dsw-alias-label-primary); }
.ri-segBtn[aria-pressed='true'], .ri-segBtn[aria-checked='true'] { background: var(--ri-surface); color: var(--ri-blue); box-shadow: var(--ri-shadow); font-weight: 650; }
.ri-segBtn:disabled { opacity: .55; cursor: progress; }
.ri-choiceHint { margin: 7px 0 0; font-size: 11px; line-height: 17px; color: var(--ri-muted); }
.ri-sectionHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 2px; }
.ri-sectionTitle { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
.ri-count { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 7px; background: var(--ri-subtle); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; }
.ri-search { position: relative; display: flex; align-items: center; width: 180px; max-width: 52%; }
.ri-search svg { position: absolute; left: 9px; width: 14px; height: 14px; color: var(--ri-muted); pointer-events: none; }
.ri-search input { width: 100%; height: 30px; padding: 0 10px 0 29px; border-radius: 9px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
.ri-search input::placeholder { color: var(--ri-muted); }
.ri-search input:focus { border-color: var(--ri-blue); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ri-blue) 12%, transparent); }
.ri-serverGrid { display: flex; flex-direction: column; gap: 8px; }
.ri-server { border-radius: 13px; background: var(--ri-surface); border: 1px solid var(--ri-line); transition: border-color .16s ease, box-shadow .16s ease, background .16s ease; }
.ri-server:hover { border-color: var(--ri-line-strong); }
.ri-server[data-open='true'] { border-color: color-mix(in srgb, var(--ri-blue) 23%, var(--ri-line)); box-shadow: var(--ri-shadow); }
.ri-serverTop { appearance: none; width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 13px; border: 0; border-radius: 13px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.ri-serverTop:hover .ri-serverName { color: var(--ri-blue); }
.ri-avatar { flex: none; width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; background: color-mix(in srgb, var(--ri-blue) 9%, transparent); color: var(--ri-blue); font-size: 12px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; }
.ri-avatar--http { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); color: var(--dsw-alias-state-success-primary); }
.ri-serverMain { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.ri-serverTitleRow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
.ri-serverName { font-size: 13px; line-height: 19px; font-weight: 650; letter-spacing: -.01em; transition: color .15s ease; }
.ri-pill { display: inline-flex; align-items: center; gap: 5px; height: 21px; padding: 0 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; line-height: 1; white-space: nowrap; background: var(--ri-subtle); color: var(--dsw-alias-label-secondary); }
.ri-pill i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.ri-pill--ok { color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 84%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.ri-pill--warn { color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); }
.ri-pill--error { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.ri-pill--blue { color: var(--ri-blue); background: color-mix(in srgb, var(--ri-blue) 10%, transparent); }
.ri-serverMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 7px; font-size: 11.5px; line-height: 17px; color: var(--ri-muted); }
.ri-serverMeta b { color: var(--dsw-alias-label-secondary); font-weight: 550; }
.ri-sep { opacity: .55; }
.ri-chevron svg { width: 15px; height: 15px; }
.ri-chevron { flex: none; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 8px; color: var(--ri-muted); transition: transform .18s ease, background .15s ease, color .15s ease; }
.ri-serverTop:hover .ri-chevron { background: var(--ri-subtle); color: var(--dsw-alias-label-primary); }
.ri-server[data-open='true'] .ri-chevron { transform: rotate(180deg); color: var(--ri-blue); }
.ri-serverBody { margin: 0 13px; padding: 12px 0 13px 50px; border-top: 1px solid var(--ri-line); display: flex; flex-direction: column; gap: 9px; }
.ri-serverBody .ri-toolBar { margin-top: 0 !important; gap: 6px !important; }
.ri-serverBody .ri-filterInput { flex: 1 1 150px !important; height: 28px; padding: 0 9px !important; border-radius: 8px !important; border: 1px solid var(--ri-line) !important; background: var(--ri-surface) !important; font-size: 11.5px !important; color: var(--dsw-alias-label-primary) !important; outline: none; }
.ri-serverBody .ri-filterInput:focus { border-color: var(--ri-blue) !important; }
.ri-miniBtn { appearance: none; display: inline-flex; align-items: center; height: 27px; padding: 0 9px; border-radius: 8px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: all .15s ease; }
.ri-miniBtn:hover { color: var(--dsw-alias-label-primary); background: var(--ri-subtle); border-color: var(--ri-line-strong); }
.ri-miniBtn:disabled { opacity: .48; cursor: default; }
.ri-toolList { display: flex; flex-direction: column; margin-top: 0 !important; border-top: 1px solid var(--ri-line) !important; padding-top: 4px !important; max-height: 270px !important; gap: 0 !important; }
.ri-toolRow { display: grid !important; grid-template-columns: auto minmax(90px, .45fr) minmax(0, 1fr); align-items: center; gap: 8px !important; padding: 6px 0; border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); min-width: 0; }
.ri-toolRow:last-child { border-bottom: 0; }
.ri-toolBtn { appearance: none; height: 23px; padding: 0 8px; border-radius: 999px; border: 1px solid var(--ri-line); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: all .15s ease; }
.ri-toolBtn:hover { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }
.ri-toolBtn[data-disabled='true'] { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 32%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent); }
.ri-toolBtn:disabled { opacity: .5; cursor: progress; }
.ri-toolName { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11.5px; font-weight: 550; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ri-toolDesc { font-size: 11.5px; color: var(--ri-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.ri-toolFoot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ri-textBtn { appearance: none; display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; padding: 2px 0; color: var(--dsw-alias-label-tertiary); font-size: 11.5px; cursor: pointer; border-radius: 5px; transition: color .15s ease; }
.ri-textBtn:hover { color: var(--dsw-alias-label-primary); }
.ri-toolCountNote { font-size: 11px; color: var(--ri-muted); }
.ri-emptyState { padding: 30px 16px; text-align: center; border: 1px dashed var(--ri-line-strong); border-radius: 14px; color: var(--ri-muted); font-size: 12px; }
.ri-advanced { border-radius: 13px; background: var(--ri-subtle); border: 1px solid var(--ri-line); overflow: hidden; }
.ri-advanced > summary { list-style: none; display: flex; align-items: center; gap: 10px; padding: 12px 14px; cursor: pointer; user-select: none; }
.ri-advanced > summary::-webkit-details-marker { display: none; }
.ri-advGlyph { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 8px; background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 14px; border: 1px solid var(--ri-line); }
.ri-advText { flex: 1; min-width: 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; }
.ri-advTitle { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.ri-advSub { font-size: 11px; color: var(--ri-muted); }
.ri-advChev { color: var(--ri-muted); font-size: 12px; transition: transform .18s ease; }
.ri-advanced[open] .ri-advChev { transform: rotate(180deg); }
.ri-advBody { display: flex; flex-direction: column; gap: 10px; padding: 2px 10px 10px; }
.ri-advBody > div { background: var(--ri-surface) !important; border-color: var(--ri-line) !important; border-radius: 11px !important; padding: 11px 12px !important; }
.ri-advBody input[type='range'] { accent-color: var(--ri-blue); }
.ri-legacy .ri-card { background: var(--ri-subtle); }
@media (max-width: 640px) { .ri-overview { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ri-header { flex-wrap: wrap; } .ri-serverBody { padding-left: 12px; } .ri-toolRow { grid-template-columns: auto 1fr; } .ri-toolDesc { grid-column: 1 / -1; white-space: normal; } }
@media (prefers-reduced-motion: reduce) { .ri-shell *, .ri-shell *::before, .ri-shell *::after { transition: none !important; } }
`
