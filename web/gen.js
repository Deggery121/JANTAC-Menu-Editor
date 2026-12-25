// JANFU Menu Editor - turns a project into the addon's text files.
// The generated main menu behaves like the hand-built JANTAC_UI v37.
(function (root) {
  'use strict';

  // Layout is drawn on a 1600x900 design stage, centred on the screen (same idea the
  // In Memoriam window used). Generated SQF converts design pixels to Arma UI units.
  const DESIGN_W = 1600, DESIGN_H = 900;

  function defaultProject() {
    return {
      version: 1,
      addon: { prefix: 'JANTAC_UI', patch: 'JANTAC_UI_MenuLogo', author: 'JANFU',
        requiredAddons: ['A3_Ui_F', 'cba_xeh', 'cba_ui', 'ARMSCor_Common', 'fow_ui_c', 'ace_optionsmenu', 'cwr3_intro'] },
      main: {
        crest: { show: true, image: 'assets/crest.png', cx: 800, y: 144, size: 180 },
        title: { show: true, text: 'JANFU TACTICAL', cx: 800, y: 336, w: 1200, size: 56, font: 'PuristaBold', color: '#ffffff', outline: 2 },
        tagline: { show: true, text: 'QUALITY ARMA GAMING SINCE 2014', cx: 800, y: 414, w: 1200, size: 20, font: 'PuristaMedium', color: '#ffffff', outline: 1 },
        deploy: { show: true, label: 'DEPLOY', host: 'janfu.ddns.net', port: 2302, password: 'seagull', color: '#2f56d8', style: 'jantac', cx: 800, cy: 484, w: 480 },
        links: { show: true, cx: 800, cy: 565, h: 45, gap: 42 },
        topBar: { solid: true, color: '#131418', editor: { show: true, label: 'EDITOR', world: 'Altis' } },
        icons: { recolor: true, session: '#4d8cff', exit: '#e62e2e' },
        hide: { topLogo: true, fowLogo: true, fowImages: true, modIcons: true, ace: true },
        memorial: { include: true }
      },
      links: [
        { label: 'MISSION MAKING TOOL', url: 'https://deggery121.github.io/A3-JANTAC-Mission-Framework-Tool/', main: true, pause: true },
        { label: 'JANFU.WORK', url: 'https://www.janfu.work/', main: true, pause: true }
      ],
      linkStyle: { accent: '#7d9bff', style: 'jantac' },
      pause: {
        enabled: true,
        dim: 0.45,
        restyle: { on: true, style: 'flat', heading: 'text', headTop: 'Game', headBottom: 'PAUSED', color: '#2f56d8', opacity: 0.6, x: 110, y: 250, w: 360, h: 42, gap: 6, font: 19, subH: 34, subFont: 17, indent: 24 },
        crest: { show: true, cx: 1340, y: 120, size: 150 },
        title: { show: true, text: 'JANFU TACTICAL', cx: 1340, y: 282, w: 520, size: 36, font: 'PuristaBold', color: '#ffffff', outline: 2 },
        tagline: { show: true, text: 'QUALITY ARMA GAMING SINCE 2014', cx: 1340, y: 334, w: 520, size: 15, font: 'PuristaSemibold', color: '#ffffff', outline: 1 },
        links: { show: true, cx: 1340, cy: 398, h: 34, gap: 28 }
      },
      // optional picture down the left edge (the user's own image) and an optional full-screen scanline layer
      overlay: { image: '', custom: null, aspect: 0.6, trim: 1, shift: 0, opacity: 0.5, fade: 0.55, main: true, pause: true, scan: false, scanOpacity: 0.3, scanMain: true, scanPause: true },
      backgrounds: [],
      music: { include: true, file: 'assets/music.ogg', duration: 188, volume: 1, loop: true },
      world: { start: 'VR', vanillaScenes: true, scene: { on: true }, backdrop: { on: true, color: '#090b0e', crest: 0.1 } },
      build: { outDir: '', backup: true, exportFolder: '' },
      preview: { bg: 0 }
    };
  }

  // ---------------------------------------------------------------- helpers
  const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';          // SQF / config string
  const n = (v) => (Math.round(v * 1000) / 1000).toString();
  function rgba(hex, a) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    return '[' + [r, g, b, a == null ? 1 : a].map(n).join(', ') + ']';
  }
  const cfgColor = (hex, a) => rgba(hex, a).replace('[', '{').replace(']', '}');
  function origin(url) { try { const u = new URL(url); return u.protocol + '//' + u.host + '/*'; } catch (e) { return null; } }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'item'; }

  // Rectangles (design px) for every element of a menu. linkFr[i] = visible width fraction of link texture i.
  function layout(P, which, linkFr) {
    const M = which === 'pause' ? P.pause : P.main, out = {};
    const c = M.crest; if (c.show) out.crest = { x: c.cx - c.size / 2, y: c.y, w: c.size, h: c.size };
    for (const k of ['title', 'tagline']) { const t = M[k]; if (t.show && t.text) out[k] = { x: t.cx - t.w / 2, y: t.y, w: t.w, h: t.size * 1.35 }; }
    if (which === 'main' && M.deploy.show) { const d = M.deploy, h = d.w / 4; out.deploy = { x: d.cx - d.w / 2, y: d.cy - h / 2, w: d.w, h, vis: [0.06, 0.2, 0.88, 0.6] }; }
    const L = M.links, items = P.links.map((it, i) => ({ it, i })).filter(o => o.it[which === 'pause' ? 'pause' : 'main'] && o.it.label);
    if (L.show && items.length) {
      const W = L.h * 8, fr = items.map(o => (linkFr && linkFr[o.i]) || 0.6);
      const total = fr.reduce((a, f) => a + f * W, 0) + L.gap * (items.length - 1);
      let x = L.cx - total / 2;
      out.links = items.map((o, k) => {
        const f = fr[k], r = { idx: o.i, x: x - (1 - f) / 2 * W, y: L.cy - L.h / 2, w: W, h: L.h, vis: [(1 - f) / 2, 0.15, f, 0.7] };
        x += f * W + L.gap; return r;
      });
      out.linksBox = { x: L.cx - total / 2, y: L.cy - L.h / 2, w: total, h: L.h };
    }
    return out;
  }

  // shared SQF helpers: design px -> UI units on a centred 1600x900 stage
  const SQF_HELPERS = String.raw`private _S  = (safeZoneH / pixelH) / 900;          // screen pixels per design pixel
private _rx = {0.5 + ((_this select 0) - 800) * _S * pixelW};
private _ry = {safeZoneY + (_this select 1) * _S * pixelH};
private _rect = {params ["_x", "_y", "_w", "_h"]; [[_x, _y] call _rx, [_x, _y] call _ry, _w * _S * pixelW, _h * _S * pixelH]};
private _mk = {
    params ["_cls", "_idc", "_pos"];
    private _c = _display ctrlCreate [_cls, _idc];
    _c ctrlSetPosition _pos;
    _c ctrlCommit 0;
    _c
};
// text with an even black outline: 8 black copies nudged _px screen pixels, then the real text
private _outlined = {
    params ["_pos", "_text", "_font", "_size", "_col", "_px"];
    private _one = {
        params ["_p", "_c"];
        private _t = ["JANFU_RscTextC", -1, _p] call _mk;
        _t ctrlSetFont _font; _t ctrlSetFontHeight (_size * _S * pixelH); _t ctrlSetText _text; _t ctrlSetTextColor _c; _t ctrlCommit 0; _t
    };
    if (_px > 0) then {
        { _x params ["_dx", "_dy"];
          [[(_pos select 0) + _dx * _px * pixelW, (_pos select 1) + _dy * _px * pixelH, _pos select 2, _pos select 3], [0, 0, 0, 1]] call _one;
        } forEach [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
    };
    [_pos, _col] call _one
};
// textured button: picture + invisible hit area over its visible part; hover swaps to the _hot texture
private _texBtn = {
    params ["_idc", "_pos", "_tex", "_vis"];
    _pos params ["_x", "_y", "_w", "_h"];
    private _pic = ["RscPicture", -1, _pos] call _mk;
    _pic ctrlSetText (_tex + ".paa");
    private _hit = ["JANFU_RscHit", _idc, [_x + (_vis select 0) * _w, _y + (_vis select 1) * _h, (_vis select 2) * _w, (_vis select 3) * _h]] call _mk;
    _hit setVariable ["JANFU_pic", [_pic, _tex + ".paa", _tex + "_hot.paa"]];
    _hit ctrlAddEventHandler ["MouseEnter", {params ["_c"]; (_c getVariable "JANFU_pic") params ["_p", "_n", "_h"]; _p ctrlSetText _h}];
    _hit ctrlAddEventHandler ["MouseExit",  {params ["_c"]; (_c getVariable "JANFU_pic") params ["_p", "_n", "_h"]; _p ctrlSetText _n}];
    _hit
};`;

  function sqfElements(P, which, lay, pre) {
    const M = which === 'pause' ? P.pause : P.main, s = [];
    const R = (r) => `([${n(r.x)}, ${n(r.y)}, ${n(r.w)}, ${n(r.h)}] call _rect)`;
    if (lay.crest) s.push(`// crest\nprivate _crestPic = ["RscPicture", -1, ${R(lay.crest)}] call _mk;\n_crestPic ctrlSetText "\\${pre}\\data\\crest.paa";`);
    for (const k of ['title', 'tagline']) if (lay[k]) {
      const t = M[k];
      s.push(`// ${k}\n[${R(lay[k])}, ${q(t.text)}, ${q(t.font)}, ${n(t.size)}, ${rgba(t.color)}, ${t.outline | 0}] call _outlined;`);
    }
    if (lay.deploy) {
      const d = M.deploy, target = `${d.host}:${d.port}`;
      s.push(`// DEPLOY: join the server
private _deploy = [98720, ${R(lay.deploy)}, "\\${pre}\\data\\ui\\deploy", [${lay.deploy.vis.map(n).join(', ')}]] call _texBtn;
_deploy ctrlSetTooltip ${q('Join ' + target)};
_deploy ctrlAddEventHandler ["ButtonClick", {
    diag_log ${q('[JANFU_Play] connecting to ' + target)};
    connectToServer [${q(d.host)}, ${d.port | 0}, ${q(d.password || '')}];
}];`);
    }
    if (lay.links) lay.links.forEach((r, k) => {
      const it = P.links[r.idx];
      s.push(`// link: ${it.label.replace(/\n/g, ' ')}
private _lnk${k} = [${98721 + k}, ${R(r)}, "\\${pre}\\data\\ui\\link_${r.idx}", [${r.vis.map(n).join(', ')}]] call _texBtn;
_lnk${k} ctrlSetURL ${q(it.url)};`);
    });
    return s.join('\n\n');
  }

  // ---------------------------------------------------------------- menuLogo.sqf
  function genMenu(P, lay, bgCount) {
    const pre = P.addon.prefix, M = P.main, H = M.hide;
    const bgs = []; for (let i = 1; i <= bgCount; i++) bgs.push(q(`\\${pre}\\data\\bg\\bg_${String(i).padStart(2, '0')}.jpg`));
    const parts = [];
    parts.push(String.raw`// ${pre} main menu - generated by JANFU Menu Editor. Edit the project in the editor, not this file.
params ["_display"];
private _sx = safeZoneX; private _sy = safeZoneY; private _sw = safeZoneW; private _sh = safeZoneH;
diag_log "[JANFU_Menu] building menu";
private _logos = (allControls _display) select {(ctrlClassName _x) in ["Logo", "LogoApex"]};`);
    if (H.topLogo) parts.push(`// top-bar logo (CWR3 / Arma) hidden: the crest sits in the centre instead\n{ _x ctrlShow false; } forEach _logos;`);
    if (H.fowImages) parts.push(String.raw`// Faces of War still-image background and any other full-screen picture
{
    private _ctrl = _x; private _t = toLower (ctrlText _ctrl); private _p = ctrlPosition _ctrl;
    if (_t != "" && {!(ctrlIDC _ctrl in [98750, 98751, 98752])}) then {
        if (((_t find "fow") >= 0) || {((_p select 2) > 0.5) && ((_p select 3) > 0.5)}) then {
            diag_log format ["[JANFU_Menu] hiding %1 (%2)", ctrlClassName _ctrl, _t];
            _ctrl ctrlShow false; _ctrl ctrlSetFade 1; _ctrl ctrlCommit 0;
        };
    };
} forEach (allControls _display);`);
    if (bgCount) parts.push(`// random background, chosen once per game launch
private _bgs = [
    ${bgs.join(',\n    ')}
];
private _bgPick = uiNamespace getVariable ["JANFU_bgPick", ""];
if (_bgPick == "" || {!(_bgPick in _bgs)}) then { _bgPick = selectRandom _bgs; uiNamespace setVariable ["JANFU_bgPick", _bgPick]; };
private _bgCtrl = _display displayCtrl 98750;
if (!isNull _bgCtrl) then {
    _bgCtrl ctrlSetText _bgPick;
    _bgCtrl ctrlSetPosition [safeZoneXAbs, safeZoneY, safeZoneWAbs, safeZoneH];
    _bgCtrl ctrlCommit 0;
};
diag_log format ["[JANFU_Menu] background %1 (file exists: %2)", _bgPick, fileExists _bgPick];`);
    parts.push(SQF_HELPERS);
    if (M.topBar.solid) {
      const c = M.topBar.color, hx = c.replace('#', '');
      const cc = [0, 2, 4].map(i => n(parseInt(hx.slice(i, i + 2), 16) / 255));
      parts.push(String.raw`// solid top bar: recolour the bar's panels, flatten its textured strips, fill the strip above it
private _barTop = _sy + 0.033 * _sh;
private _barBot = _sy + 0.068 * _sh;
private _barCol = ${rgba(c)};
{
    private _p = ctrlPosition _x; private _t = toLower (ctrlText _x);
    if ((ctrlType _x == 0) && {(_p select 1) >= _barTop - 0.02} && {((_p select 1) + (_p select 3)) <= _barBot + 0.02} && {(_p select 3) > 0.01}) then {
        if (_t == "") then { _x ctrlSetBackgroundColor _barCol; };
        if (!(_x in _logos) && {(_t find ".paa" >= 0) || {_t find "#(" == 0}}) then {
            _x ctrlSetText "#(argb,8,8,3)color(${cc.join(',')},1)"; _x ctrlSetTextColor [1, 1, 1, 1];
        };
    };
    if ((ctrlClassName _x) in ["BackgroundBar"]) then { _x ctrlSetBackgroundColor _barCol; };
} forEach (allControls _display);
private _capTop = ["RscText", 98703, [_sx, _sy, _sw, _barTop - _sy]] call _mk;
_capTop ctrlSetBackgroundColor _barCol;`);
    }
    parts.push(sqfElements(P, 'main', lay, pre));
    if (H.ace) parts.push(String.raw`// ACE version / logo box (bottom right)
{
    private _t = toLower (ctrlText _x);
    if ((ctrlClassName _x) find "ACE_news" == 0 || {(_t find "\z\ace\") >= 0} || {(_t find "version:") == 0} || {(_t find "latest:") == 0}) then { _x ctrlShow false; };
} forEach (allControls _display);`);
    if (M.icons.recolor) {
      const lighten = (hex) => { const h = hex.replace('#', ''); return '#' + [0, 2, 4].map(i => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * 0.35)).toString(16).padStart(2, '0')).join(''); };
      parts.push(`// player icon and exit icon colours (re-applied on every mouse move: the menu's own hover code resets them)
private _icons = [];
{
    private _cls = ctrlClassName _x;
    if (_cls in ["TitleSession", "Exit"]) then {
        private _base = [${rgba(M.icons.exit)}, ${rgba(M.icons.session)}] select (_cls == "TitleSession");
        private _hot  = [${rgba(lighten(M.icons.exit))}, ${rgba(lighten(M.icons.session))}] select (_cls == "TitleSession");
        _x setVariable ["JANFU_col", [_base, _hot]]; _x setVariable ["JANFU_hot", false];
        _x ctrlSetTextColor _base;
        _x ctrlAddEventHandler ["MouseEnter", {params ["_c"]; _c setVariable ["JANFU_hot", true];  _c ctrlSetTextColor ((_c getVariable "JANFU_col") select 1)}];
        _x ctrlAddEventHandler ["MouseExit",  {params ["_c"]; _c setVariable ["JANFU_hot", false]; _c ctrlSetTextColor ((_c getVariable "JANFU_col") select 0)}];
        _icons pushBack _x;
    };
} forEach (allControls _display);
uiNamespace setVariable ["JANFU_icons", _icons];`);
    } else parts.push('uiNamespace setVariable ["JANFU_icons", []];');
    if (M.topBar.editor.show) parts.push(String.raw`// EDITOR button in the top-bar slot where the logo was; opens Eden and picks ${M.topBar.editor.world}
private _sp = (allControls _display) select {ctrlClassName _x == "TitleSingleplayer"};
private _edBtn = _display displayCtrl 98740;
if (!(_sp isEqualTo []) && !isNull _edBtn) then {
    (ctrlPosition (_sp select 0)) params ["_spx", "_spy", "_spw", "_sph"];
    _edBtn ctrlSetPosition [0.5 - _spw / 2, _spy, _spw, _sph];
    _edBtn ctrlCommit 0;
};
uiNamespace setVariable ["JANFU_editorWorld", ${q(M.topBar.editor.world.toLowerCase())}];
_edBtn ctrlAddEventHandler ["ButtonClick", {
    params ["_b"];
    private _d = ctrlParent _b;
    private _ed = (allControls _d) select {ctrlClassName _x == "Editor"};
    if (_ed isEqualTo []) exitWith {};
    ctrlActivate (_ed select 0);
    private _want = uiNamespace getVariable ["JANFU_editorWorld", "altis"];
    private _sel = allDisplays select (count allDisplays - 1);
    if (_sel isEqualTo _d) exitWith {};
    private _done = false;
    {
        private _lb = _x;
        if (ctrlType _lb == 5) then {
            for "_i" from 0 to (lbSize _lb - 1) do {
                if (!_done && {(toLower (_lb lbData _i) == _want) || {toLower (_lb lbText _i) == _want}}) then { _lb lbSetCurSel _i; _done = true; };
            };
        };
    } forEach (allControls _sel);
    if (_done) then { ctrlActivate (_sel displayCtrl 1); };
}];`);
    // music heartbeat (also keeps the icon colours)
    const mus = P.music.include, dur = Math.max(1, P.music.duration || 0);
    parts.push(String.raw`// heartbeat on mouse events: keeps icon colours${mus ? (P.music.loop ? ' and loops the menu theme' : ' and starts the menu theme') : ''}
uiNamespace setVariable ["JANFU_musicStart", -1];
private _tick = {
    { if (!isNull _x) then { _x ctrlSetTextColor ((_x getVariable "JANFU_col") select ([0, 1] select (_x getVariable ["JANFU_hot", false]))); }; } forEach (uiNamespace getVariable ["JANFU_icons", []]);
${mus ? String.raw`    private _now = diag_tickTime;
    if (_now < (uiNamespace getVariable ["JANFU_musicNext", 0])) exitWith {};
    uiNamespace setVariable ["JANFU_musicNext", _now + 0.5];
    private _start = uiNamespace getVariable ["JANFU_musicStart", -1];
    if (_start < 0${P.music.loop ? ` || {_now - _start > ${n(dur + 0.3)}} || {(_now - _start > 3) && {getMusicPlayedTime < 0.01}}` : ''}) then {
        0 fadeMusic 1;
        playMusic "JANFU_MenuTheme";
        uiNamespace setVariable ["JANFU_musicStart", _now];
    };` : ''}
};
uiNamespace setVariable ["JANFU_musicTick", _tick];
_display displayAddEventHandler ["MouseHolding", {call (uiNamespace getVariable "JANFU_musicTick")}];
_display displayAddEventHandler ["MouseMoving",  {call (uiNamespace getVariable "JANFU_musicTick")}];
call _tick;`);
    if (M.memorial.include) parts.push(MEMORIAL.split('{{PRE}}').join(pre));
    parts.push('diag_log "[JANFU_Menu] done";');
    return parts.join('\n\n') + '\n';
  }





  // ---------------------------------------------------------------- menu backdrop (no world behind the menus)
  // [display, parent, background section name, TileGroup controls name], read from a3\ui_f's config.bin.
  // On each of these screens the first background control is a full-screen "Vignette" and the second a
  // full-screen "TileGroup". The vignette becomes the dark fill and the crest goes inside the TileGroup,
  // so both sit under every panel, title bar and button.
  const BACKDROP_DISPLAYS = [
    ["RscDisplayMultiplayer", "RscStandardDisplay", "controlsbackground", "Controls"],
    ["RscDisplayMultiplayerSetup", "RscStandardDisplay", "controlsbackground", "Controls"],
    ["RscDisplayIPAddress", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayHostSettings", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayRemoteMissions", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayMultiplayerSetupParams", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplaySingleMission", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayCampaignLoad", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayCampaignSelect", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayModLauncher", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplaySelectIsland", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayLogin", "RscStandardDisplay", "controlsBackground", "Controls"],
    ["RscDisplayOptions", null, "controlsBackground", "Controls"],
    ["RscDisplayGameOptions", null, "controlsBackground", "Controls"],
    ["RscDisplayOptionsAudio", null, "controlsBackground", "Controls"],
    ["RscDisplayConfigure", null, "controlsBackground", "Controls"],
    ["RscDisplayConfigureAction", null, "ControlsBackground", "Controls"],
    ["RscDisplayConfigureControllers", null, "controlsBackground", "Controls"],
    ["RscDisplayCustomizeController", null, "controlsBackground", "Controls"],
    ["RscDisplayNewUser", "RscStandardDisplay", "controlsBackground", "Controls"]
  ];
  // ---------------------------------------------------------------- Arma's other menus (options, multiplayer, scenarios)
  // Only colours and the title font change; layout, labels and behaviour stay Arma's. Off by default.
  const SCREENS = typeof module !== 'undefined' && module.exports ? require('./screens.js') : root.SCREENS;
  // color: hover, selected rows and Join; bar: title bar (default color); ink: text on color; text: button labels; title: title and player name
  const MENU_THEMES = {
    jantac: { name: 'JANTAC original', color: '#2f56d8', panel: '#0b0e14' },
    field: { name: 'Field', color: '#5b6b3a', panel: '#12140d' },
    night: { name: 'Night ops', color: '#a3362a', panel: '#0d0e10' },
    desert: { name: 'Desert', color: '#96602a', panel: '#17130f' },
    steel: { name: 'Steel', color: '#4c5866', panel: '#121417' },
    terminal: { name: 'Terminal', color: '#3dff6e', bar: '#0f4a22', ink: '#04140a', text: '#8dffa8', title: '#8dffa8', panel: '#06100a' },
    ww2: { name: 'WW2 stencil', color: '#c2b083', bar: '#57503a', ink: '#23221a', text: '#efe7cf', title: '#efe7cf', panel: '#1b1a13' },
    retro: { name: 'Retro signs', color: '#b8322a', ink: '#f6ead0', text: '#f2dcb4', title: '#f6ead0', panel: '#183038' },
    vietnam: { name: 'Jungle', color: '#cbb987', bar: '#3f4a28', ink: '#1f2414', text: '#e9dcb4', title: '#f0e6c8', panel: '#1b2214' }
  };
  // black or white, whichever reads better on a colour
  const inkOn = (hex) => {
    const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.22 ? '#000000' : '#ffffff';
  };
  // the theme the main menu is wearing, read from its buttons so older projects match too
  const FLAT_PRESETS = { '#2f56d8': 'jantac', '#5b6b3a': 'field', '#c8402f': 'night', '#b5793a': 'desert', '#4c5866': 'steel' };
  function matchedLook(P) {
    const d = P.main.deploy, col = (d.color || '#2f56d8').toLowerCase();
    if (d.style === 'terminal') return 'terminal';
    if (d.style === 'ribbon') return 'retro';
    if (d.style === 'stencil') return (P.linkStyle || {}).style === 'field' ? 'vietnam' : 'ww2';
    return FLAT_PRESETS[col] || '';
  }
  const menusOf = (P) => {
    const m = P.menus || {}, look = m.look || 'match', id = MENU_THEMES[look] ? look : matchedLook(P);
    const t = Object.assign({ text: '#ffffff', title: '#ffffff', ink: '#ffffff', panelA: 0.85, btnA: 0.6 }, MENU_THEMES[id] || { name: 'your main menu colour', color: P.main.deploy.color, own: true, panel: '#0b0e14' });
    const color = m.color || t.color, own = m.color || t.own, ink = own ? inkOn(color) : t.ink;
    return Object.assign({ on: false, options: true, mp: true, sp: true }, t, m, { look, color, ink, bar: own ? color : t.bar || color, title: own ? ink : t.title });
  };
  const menuScreens = (P) => { const m = menusOf(P); return m.on ? SCREENS.filter(g => m[g.id]).flatMap(g => g.screens) : []; };
  // config lines for one section (0 = backgrounds, 1 = controls) of a screen
  function menuLines(P, scr, section) {
    const m = menusOf(P), hot = cfgColor(m.color, 0.92), solid = cfgColor(m.color), ink = cfgColor(m.ink);
    const label = m.text === '#ffffff' ? '' : `color[] = ${cfgColor(m.text)}; `, head = m.title === '#ffffff' ? '' : `colorText[] = ${cfgColor(m.title)};`;
    const btn = `colorBackgroundFocused[] = ${hot}; colorBackground2[] = ${hot}; colorFocused[] = ${ink}; color2[] = ${ink};`;
    const body = {
      bar: `colorBackground[] = ${cfgColor(m.bar)};`,
      panel: `colorBackground[] = ${cfgColor(m.panel, m.panelA)};`,
      title: ('font = "PuristaBold"; ' + head).trim(),
      name: head,
      btn: `colorBackground[] = {0, 0, 0, ${n(m.btnA)}}; ` + label + btn,
      tab: btn,   // Arma's scripts colour the tabs themselves (white = open tab)
      cta: `colorBackground[] = ${solid}; ` + (m.ink === '#ffffff' ? '' : `color[] = ${ink}; `) + btn,
      list: `colorSelect[] = ${ink}; colorSelect2[] = ${ink}; colorSelectBackground[] = ${hot}; colorSelectBackground2[] = ${hot};`
    };
    return scr.edit.filter(e => e[0] === section && body[e[3]]).map(([, cls, parent, role]) => `\t\tclass ${cls}: ${parent} { ${body[role]} };`).join('\n');
  }
  function cfgMenus(P, done) {   // screens the backdrop block has not already written
    const list = menuScreens(P).filter(s => !done.has(s.id));
    return list.length ? '\n// ---- Arma\'s other menus, matching the theme ----\n' + list.map(s => `class ${s.id}${s.parent ? ': ' + s.parent : ''}
{
	class ${s.secs[0]}
	{
${menuLines(P, s, 0)}
	};
	class ${s.secs[1]}
	{
${menuLines(P, s, 1)}
	};
};`).join('\n') : '';
  }
  function cfgBackdrop(P, crestPath) {
    const b = Object.assign({ on: true, color: '#090b0e', crest: 0.1 }, P.world.backdrop || {});
    if (!b.on) return cfgMenus(P, new Set());
    const looks = menuScreens(P), hx = b.color.replace('#', ''), c = [0, 2, 4].map((i) => n(parseInt(hx.slice(i, i + 2), 16) / 255));
    const inGame = `!isNull findDisplay 46 || {!isNull findDisplay 313}`;   // a mission or Eden is running
    const out = [`
// ---- Menu backdrop: no world behind the menus (server browser, lobby, options, scenarios ...) ----
// In a mission or Eden the same option screens open from the pause menu: there they keep Arma's
// normal vignette and hide the crest, so the game stays visible behind them.`];
    for (const [disp, parent, sec, tgc] of BACKDROP_DISPLAYS) {
      const look = looks.find(s => s.id === disp);   // a class can only be opened once, so its colours go in the same block
      out.push(`class ${disp}${parent ? ': ' + parent : ''}
{
	class ${sec}
	{
		class Vignette: RscVignette
		{
			text = "#(argb,8,8,3)color(${c.join(',')},1)";
			colorText[] = {1, 1, 1, 1};
			onLoad = "if (${inGame}) then { (_this select 0) ctrlSetText '\\A3\\ui_f\\data\\gui\\rsccommon\\rscvignette\\vignette_gs.paa'; (_this select 0) ctrlSetTextColor [0, 0, 0, 0.3]; };";
		};
		class TileGroup: RscControlsGroupNoScrollbars
		{
			class ${tgc}
			{
				class JANFU_Crest: RscPicture
				{
					idc = -1;
					style = 2096;
					text = ${q(crestPath)};
					colorText[] = {1, 1, 1, ${n(b.crest)}};
					x = "0.5 - safezoneXAbs - (0.62 * safezoneH * 0.75) / 2";
					y = "(0.19 * safezoneH)";
					w = "0.62 * safezoneH * 0.75";
					h = "0.62 * safezoneH";
					onLoad = "if (${inGame}) then { (_this select 0) ctrlShow false; };";
				};
			};
		};${look ? '\n' + menuLines(P, look, 0) : ''}
	};${look ? `
	class ${look.secs[1]}
	{
${menuLines(P, look, 1)}
	};` : ''}
};`);
    }
    return out.join('\n') + cfgMenus(P, new Set(BACKDROP_DISPLAYS.map(d => d[0])));
  }

  // ---------------------------------------------------------------- pause menu config (dim + restyle)
  // Class names and parents copied from the game's own a3\ui_f config.bin, so nothing is rebased.
  const PAUSE_BUTTONS = {
    RscDisplayInterrupt: ['ButtonCancel', 'ButtonSave', 'ButtonRevert', 'ButtonOptions', 'ButtonVideo', 'ButtonAudio', 'ButtonControls', 'ButtonGame', 'ButtonTutorialHints', 'ButtonReturnToHub', 'ButtonAbort', 'ButtonSkip', 'ButtonAgain'],
    RscDisplayMPInterrupt: ['ButtonCancel', 'ButtonSAVE', 'ButtonSkip', 'ButtonRespawn', 'ButtonOptions', 'ButtonVideo', 'ButtonAudio', 'ButtonControls', 'ButtonGame', 'ButtonTutorialHints', 'ButtonAbort'],
  };
  const RS_DEFAULT = { on: true, style: 'flat', heading: 'text', headTop: 'Game', headBottom: 'PAUSED', color: '#2f56d8', opacity: 0.6, x: 110, y: 250, w: 360, h: 42, gap: 6, font: 19, subH: 34, subFont: 17, indent: 24 };
  const rsOf = (P) => Object.assign({}, RS_DEFAULT, P.pause.restyle || {});
  const PAUSE_SUBS = ['ButtonVideo', 'ButtonAudio', 'ButtonControls', 'ButtonGame'];
  const PAUSE_NAME_PARENT = { RscDisplayInterrupt: 'Title', RscDisplayMPInterrupt: 'CA_Title' };
  // textured pause buttons: which texture set each of Arma's buttons uses
  const PB_KEY = { ButtonCancel: 'continue', ButtonSave: 'save', ButtonSAVE: 'save', ButtonRevert: 'restart', ButtonOptions: 'options', ButtonTutorialHints: 'manual', ButtonAbort: 'abort' };
  const pbKey = (b) => PAUSE_SUBS.includes(b) ? 'sub' : (PB_KEY[b] || 'other');
  const PAUSE_KEYS = ['continue', 'save', 'restart', 'options', 'manual', 'abort', 'other', 'sub'];
  const PAUSE_LABELS = { continue: 'CONTINUE', save: 'SAVE', restart: 'RESTART', options: 'OPTIONS', manual: 'FIELD MANUAL', abort: 'ABORT', other: 'RESPAWN', sub: 'CONTROLS' };
  // per theme: label colour per button, label indent and alignment, title and player-name colours, label font
  const PAUSE_TEXT = {
    terminal: { def: '#8dffa8', abort: '#ff8a8a', left: 30, align: 'left', title: '#5dff85', name: '#8dffa8', font: 'PuristaSemibold' },
    ww2: { def: '#23221a', left: 14, align: 'left', title: '#e6dcc0', name: '#e6dcc0', font: 'PuristaBold' },
    retro: { def: '#b8322a', restart: '#f6ecd6', manual: '#4b4130', abort: '#f6ecd6', left: 0, align: 'center', title: '#f6ead0', name: '#f2dcb4', font: 'PuristaBold' },
    vietnam: { def: '#1f2414', abort: '#f2e6c8', left: 14, align: 'left', title: '#e9dcb4', name: '#e9dcb4', font: 'PuristaBold' }
  };
  const textured = (r) => r.on && r.style && r.style !== 'flat' && PAUSE_TEXT[r.style];
  // The GAME PAUSED heading has its own settings (P.pause.heading). Nothing about it follows the theme.
  // mode: 'text' (Arma's own title; words replaces its text when filled in), a drawn style with the user's words, or one of HEAD_PICS.
  const HEAD_DEFAULT = { mode: 'text', words: '', top: 'Game', bottom: 'PAUSED', fill: '', edge: '', accent: '', textColor: '', size: 150, dx: 0, dy: 0, own: true };
  // finished heading pictures that ship with the editor; aspect = width / height, size = half the width in design px
  const HEAD_PICS = [
    ['script_stacked', 'Diner script', 657 / 252, 170], ['script_line', 'Diner script, one line', 929 / 169, 200], ['red_stars', 'Red stars', 1072 / 484, 170],
    ['stencil_stars', 'Stencil and stars', 937 / 95, 200], ['stencil_drips', 'Dripping stencil', 868 / 126, 200], ['sprayed', 'Sprayed stencil', 798 / 145, 190],
    ['war_paint', 'War paint', 785 / 151, 190], ['night_vision', 'Night vision', 966 / 175, 200], ['pixel_terminal', 'Pixel terminal', 892 / 111, 200]
  ].map(([id, name, aspect, size]) => ({ id, name, aspect, size, image: 'assets/headings/' + id + '.webp' }));
  function headingData(P) {
    const saved = P.pause.heading;
    if (saved && saved.own) return Object.assign({}, HEAD_DEFAULT, saved);
    // projects from when the heading followed the theme: keep what they looked like, as the heading's own settings
    const r = rsOf(P), old = P.pause.restyle || {}, th = textured(r), d = Object.assign({}, HEAD_DEFAULT, { mode: 'auto' },
      saved || Object.assign({}, old.headTop != null ? { top: old.headTop } : {}, old.headBottom != null ? { bottom: old.headBottom } : {}, old.heading === 'retro' ? { mode: 'retro' } : {}));
    if (d.mode === 'auto') d.mode = r.style === 'retro' ? 'retro' : 'text';
    if (!d.textColor && th) d.textColor = th.title;
    d.own = true; return d;
  }
  const ownWords = (hd) => hd.pic ? '' : (hd.words || '').trim();   // the user's text for Arma's title, '' = leave it alone
  function headingOf(P) {
    const d = headingData(P), pic = HEAD_PICS.find(p => p.id === d.mode), style = rsOf(P).on ? d.mode : 'text', aspect = pic ? pic.aspect : 2;
    return Object.assign(d, { style, image: pic ? pic.image : '', aspect, pic: style !== 'text', h: style !== 'text' ? Math.round(d.size * 2 / aspect) : 0 });
  }
  // overlays that ship with the editor (picked per project; none is on by default)
  const OVERLAY_GROUPS = [['country', 'Country flags'], ['arma', 'Arma 3 flags'], ['other', 'Other']];
  const OVERLAYS = [
    { group: 'country', id: 'flag', name: 'United States', image: 'assets/overlays/american_flag.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'canada', name: 'Canada', image: 'assets/overlays/flag_canada.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'uk', name: 'United Kingdom', image: 'assets/overlays/flag_uk.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'australia', name: 'Australia', image: 'assets/overlays/flag_australia.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'germany', name: 'Germany', image: 'assets/overlays/flag_germany.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'russia', name: 'Russia', image: 'assets/overlays/flag_russia.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'china', name: 'China', image: 'assets/overlays/flag_china.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'ukraine', name: 'Ukraine', image: 'assets/overlays/flag_ukraine.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'brazil', name: 'Brazil', image: 'assets/overlays/flag_brazil.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'mexico', name: 'Mexico', image: 'assets/overlays/flag_mexico.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'country', id: 'kuwait', name: 'Kuwait', image: 'assets/overlays/flag_kuwait.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'nato', name: 'NATO', image: 'assets/overlays/a3_nato.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'csat', name: 'CSAT', image: 'assets/overlays/a3_csat.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'fia', name: 'FIA', image: 'assets/overlays/a3_fia.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'aaf', name: 'AAF', image: 'assets/overlays/a3_aaf.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'ctrg', name: 'CTRG', image: 'assets/overlays/a3_ctrg.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'livonia', name: 'Livonia', image: 'assets/overlays/a3_livonia.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'rays', name: 'Green rays', image: 'assets/overlays/a3_rays.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'redstar', name: 'Red star', image: 'assets/overlays/a3_redstar.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'arma', id: 'swords', name: 'Crossed swords', image: 'assets/overlays/a3_swords.webp', aspect: 1672 / 941, trim: 0.567, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'other', id: 'vietnam', name: 'Vietnam', image: 'assets/overlays/vietnam.webp', aspect: 1672 / 941, trim: 0.49, shift: 0, opacity: 0.5, fade: 0 },
    { group: 'other', id: 'coldwar', name: 'Cold War', image: 'assets/overlays/cold_war.webp', aspect: 1344 / 756, trim: 0.497, shift: 0, opacity: 0.5, fade: 0 }
  ];
  // The part of the picture that is used: from shift (cut off the left) to trim (where its empty right side starts).
  // The full picture is as tall as the screen; w is the used part's width in design px.
  function overlayBox(o) {
    const trim = o.trim || 1, shift = Math.max(0, Math.min(o.shift || 0, trim - 0.05)), full = 900 * (o.aspect || 0.6);
    return { full, from: shift, to: trim, w: full * (trim - shift) };
  }
  const overlayOn = (P, where) => { const o = P.overlay || {}; return !!(o.image && o[where]); };
  const scanOn = (P, where) => { const o = P.overlay || {}; return !!(o.scan && o[where === 'main' ? 'scanMain' : 'scanPause']); };
  // the overlay and scanline pictures, as background-layer controls (under every button)
  function cfgLayers(P, where, tab, only) {   // only: 'overlay' or 'scan' (default both)
    const o = P.overlay || {}, pre = P.addon.prefix, L = [];
    if (only !== 'scan' && overlayOn(P, where)) L.push(`${tab}class JANFU_Overlay: RscPicture
${tab}{
${tab}	idc = 98751;
${tab}	text = ${q('\\' + pre + '\\data\\overlay.paa')};
${tab}	x = "safezoneX";
${tab}	y = "safezoneY";
${tab}	w = "${n(overlayBox(o).w)} * (safezoneH / 900) * 0.75";
${tab}	h = "safezoneH";
${tab}	colorText[] = {1, 1, 1, ${n(o.opacity == null ? 0.5 : o.opacity)}};
${tab}};`);
    if (only !== 'overlay' && scanOn(P, where)) L.push(`${tab}class JANFU_Scanlines: RscPicture
${tab}{
${tab}	idc = 98752;
${tab}	text = ${q('\\' + pre + '\\data\\scanlines.paa')};
${tab}	x = "safezoneXAbs";
${tab}	y = "safezoneY";
${tab}	w = "safezoneWAbs";
${tab}	h = "safezoneH";
${tab}	colorText[] = {1, 1, 1, ${n(o.scanOpacity == null ? 0.3 : o.scanOpacity)}};
${tab}};`);
    return L.join('\n');
  }
  function cfgPause(P) {
    const pz = P.pause, rs = rsOf(P).on, dim = pz.dim > 0, layers = overlayOn(P, 'pause') || scanOn(P, 'pause');
    if (!rs && !dim && !layers) return '';
    const out = [];
    for (const disp of ['RscDisplayInterrupt', 'RscDisplayMPInterrupt']) {
      const L = [`
// pause menu (${disp === 'RscDisplayInterrupt' ? 'single player / editor' : 'multiplayer'})${dim ? ': dim layer behind every control' : ''}${rs ? (dim ? ' +' : ':') + ' JANFU-styled buttons and title' : ''}
class ${disp}: RscStandardDisplay
{
	class controlsBackground
	{`];
      if (rs) L.push(`		class TitleBackground: RscText { colorBackground[] = {0, 0, 0, 0}; };`);
      // the overlay goes under the dim layer, so the title and buttons stay readable on top of it
      if (overlayOn(P, 'pause')) L.push(cfgLayers(P, 'pause', '\t\t', 'overlay'));
      if (dim) L.push(`		class JANFU_PauseDim: RscText
		{
			idc = 98790;
			text = "";
			x = "safezoneXAbs";
			y = "safezoneY";
			w = "safezoneWAbs";
			h = "safezoneH";
			colorBackground[] = {0, 0, 0, ${n(pz.dim)}};
		};`);
      if (scanOn(P, 'pause')) L.push(cfgLayers(P, 'pause', '\t\t', 'scan'));
      L.push(`	};`);
      if (rs) {
        const r = rsOf(P), bg = `{0, 0, 0, ${n(r.opacity)}}`, hot = cfgColor(r.color, 0.92), th = textured(r);
        const hd = headingOf(P), titleCol = hd.pic ? '{0, 0, 0, 0}' : hd.textColor ? cfgColor(hd.textColor) : '{1, 1, 1, 1}';
        const nameCol = th ? cfgColor(th.name, 0.85) : '{1, 1, 1, 0.6}';
        L.push(`	class controls
	{
		class Title: RscTitle
		{${ownWords(hd) ? `
			text = ${q(ownWords(hd))};` : disp === 'RscDisplayInterrupt' ? `
			text = "GAME PAUSED";` : ''}
			font = "PuristaBold";
			sizeEx = "24 * safezoneH / 900";
			colorText[] = ${titleCol};
		};
		// debug console: start just right of the button column (it's too big to shrink)
		class DebugConsole: RscDebugConsole { x = "0.5 + (${n(r.x + r.w + 20)} - 800) * (safezoneH / 900) * 0.75"; };
		class PlayersName: ${PAUSE_NAME_PARENT[disp]} { font = "PuristaMedium"; sizeEx = "18 * safezoneH / 900"; colorText[] = ${nameCol}; };`);
        if (th) {
          const pre = P.addon.prefix, tex = (k, s) => q(`\\${pre}\\data\\ui\\pause_${k}${s}.paa`);
          const centre = th.align === 'center', left = `"${n(th.left)} * (safezoneH / 900) * 0.75"`;
          for (const b of PAUSE_BUTTONS[disp]) {
            const sub = PAUSE_SUBS.includes(b), k = pbKey(b), ink = th[k] || th.def;
            L.push(`		class ${b}: RscButtonMenu
		{
			animTextureNormal = ${tex(k, '')};
			animTextureDefault = ${tex(k, '')};
			animTextureOver = ${tex(k, '_hot')};
			animTextureFocused = ${tex(k, '_hot')};
			animTexturePressed = ${tex(k, '_hot')};
			animTextureDisabled = ${tex(k, '_off')};
			textureNoShortcut = "#(argb,8,8,3)color(0,0,0,0)";
			colorBackground[] = {1, 1, 1, 1};
			colorBackgroundFocused[] = {1, 1, 1, 1};
			colorBackground2[] = {1, 1, 1, 1};
			color[] = ${cfgColor(ink)};
			color2[] = ${cfgColor(ink)};
			colorFocused[] = ${cfgColor(ink)};
			colorText[] = ${cfgColor(ink)};
			colorDisabled[] = ${cfgColor(ink, 0.45)};
			size = "${n(sub ? r.subFont : r.font)} * safezoneH / 900";
			sizeEx = "${n(sub ? r.subFont : r.font)} * safezoneH / 900";
			class TextPos { left = ${centre ? 0 : left}; top = 0; right = ${centre ? 0 : 0.005}; bottom = 0; forceMiddle = 1; };
			class Attributes { font = ${q(th.font)}; color = ${q(ink)}; align = ${q(th.align)}; shadow = "false"; };
		};`);
          }
          L.push(`	};`);
          L.push(`};`);
          out.push(L.join('\n'));
          continue;
        }
        for (const b of PAUSE_BUTTONS[disp]) { const sub = PAUSE_SUBS.includes(b); L.push(`		class ${b}: RscButtonMenu
		{
			colorBackground[] = ${bg};
			colorBackgroundFocused[] = ${hot};
			colorBackground2[] = ${hot};
			colorFocused[] = {1, 1, 1, 1};
			color2[] = {1, 1, 1, 1};
			colorText[] = {1, 1, 1, 1};
			size = "${n(sub ? r.subFont : r.font)} * safezoneH / 900";
			sizeEx = "${n(sub ? r.subFont : r.font)} * safezoneH / 900";
			class TextPos { left = "14 * (safezoneH / 900) * 0.75"; top = 0; right = 0.005; bottom = 0; forceMiddle = 1; };
			class Attributes { font = "PuristaSemibold"; color = "#EDEDED"; align = "left"; shadow = "false"; };
		};`); }
        L.push(`	};`);
      }
      L.push(`};`);
      out.push(L.join('\n'));
    }
    return out.join('\n');
  }


  // ---------------------------------------------------------------- pause.sqf: lay out Arma's own buttons
  // Arma's script and CBA's both place the buttons in code, so the layout has to be applied in code too.
  // Runs once when the menu opens and once per Options click; no loops.
  function sqfPauseLayout(P) {
    const r = rsOf(P), hd = headingOf(P), off = (v) => v ? (v > 0 ? ' + ' : ' - ') + n(Math.abs(v)) : '';
    return String.raw`// ---- Arma's own pause buttons: JANFU layout (look comes from config.cpp) ----------------------
uiNamespace setVariable ["JANFU_pLay", [${[r.x, r.y, r.w, r.h, r.gap, r.subH, r.indent, r.font, r.subFont, hd.h].map(n).join(', ')}]];
// the Options list: Arma's 4 buttons plus any CBA adds (Addon Options, ACE, ...)
uiNamespace setVariable ["JANFU_pSubs", {
    params ["_display"];
    private _subs = [301, 302, 303, 307] apply {_display displayCtrl _x};
    { _subs pushBackUnique _x } forEach (_display getVariable ["cba_ui_MenuButtons", []]);
    _subs select {!isNull _x}
}];
uiNamespace setVariable ["JANFU_pLayout", {
    params ["_display", ["_t", 0], ["_fadeSubs", true], ["_log", false]];
    if (isNull _display) exitWith {};
    (uiNamespace getVariable "JANFU_pLay") params ["_x0", "_y0", "_w", "_h", "_gap", "_subH", "_ind", "_fs", "_subFs", ["_hh", 0]];
    private _S = (safeZoneH / pixelH) / 900;
    private _rx = {0.5 + (_this - 800) * _S * pixelW};
    private _ry = {safeZoneY + _this * _S * pixelH};
    private _subs = [_display] call (uiNamespace getVariable "JANFU_pSubs");
    private _open = uiNamespace getVariable ["BIS_DisplayInterrupt_isOptionsExpanded", false];
    // Arma's top-level buttons (and any a mod adds there), kept in their current top-to-bottom order
    private _top = (allControls _display) select {
        ctrlType _x == 16 && {isNull ctrlParentControlsGroup _x} && {!(_x in _subs)} && {ctrlShown _x}
        && {ctrlFade _x < 0.5} && {ctrlText _x != ""} && {((ctrlPosition _x) select 0) < safeZoneX + 0.3 * safeZoneW}
    };
    private _k = [];
    { _k pushBack [(ctrlPosition _x) select 1, _forEachIndex] } forEach _top;
    _k sort true;
    _top = _k apply {_top select (_x select 1)};
    // rows: the Options list always gets its slots under Options (hidden while closed)
    private _rows = [];
    { _rows pushBack [_x, false]; if (ctrlIDC _x == 101) then { { _rows pushBack [_x, true] } forEach _subs; }; } forEach _top;
    private _total = 30 + 8;
    { if (!(_x select 1) || _open) then { _total = _total + ([_h, _subH] select (_x select 1)) + _gap }; } forEach _rows;
    private _y = _y0 min ((860 - _total) max (40 + _hh));   // move up if the open list would run off the screen
    private _place = {
        params ["_c", "_px", "_py", "_pw", "_ph"];
        _c ctrlSetPosition [_px call _rx, _py call _ry, _pw * _S * pixelW, _ph * _S * pixelH];
        _c ctrlCommit _t;
    };
    // picture heading sits just above the title row
    private _head = _display displayCtrl 98795;
    if (!isNull _head) then { [_head, _x0 - 8${off(hd.dx)}, _y - _hh + 6${off(hd.dy)}, _hh * ${n(hd.aspect)}, _hh] call _place };
    { [_display displayCtrl _x, _x0, _y, _w, 30] call _place } forEach [1050, 523, 109];
    _y = _y + 30 + 8;
    private _ys = _y;
    {
        _x params ["_c", "_sub"];
        private _ph = [_h, _subH] select _sub;
        [_c, _x0 + ([0, _ind] select _sub), _ys, _w - ([0, _ind] select _sub), _ph] call _place;
        if (ctrlIDC _c < 0) then { _c ctrlSetFontHeight (([_fs, _subFs] select _sub) * _S * pixelH) };   // buttons a mod created
        if (_sub && {_fadeSubs}) then { _c ctrlEnable _open; _c ctrlSetFade ([1, 0] select _open); _c ctrlCommit ([0, 0.15] select (_t > 0)); };
        if (!_sub || _open) then { _ys = _ys + _ph + _gap };
    } forEach _rows;
    if (_log) then {
        diag_log format ["[JANFU_Pause] options open: %1, rows: %2", _open, (_rows select {!(_x select 1) || _open}) apply { format ["%1 (%2) '%3'", ctrlClassName (_x select 0), ctrlIDC (_x select 0), ctrlText (_x select 0)] }];
    };
}];
// re-place every frame for a moment (Arma, CBA and other mods finish setting the menu up after us),
// then stop. EachFrame runs even while the game is paused.
uiNamespace setVariable ["JANFU_pSettle", {
    params ["_display", ["_keepClosed", false]];
    uiNamespace setVariable ["JANFU_pKeepClosed", _keepClosed];
    private _old = uiNamespace getVariable ["JANFU_pEF", -1];
    if (_old >= 0) then { removeMissionEventHandler ["EachFrame", _old] };
    uiNamespace setVariable ["JANFU_pSettleD", _display];
    uiNamespace setVariable ["JANFU_pSettleUntil", diag_tickTime + 0.6];
    uiNamespace setVariable ["JANFU_pEF", addMissionEventHandler ["EachFrame", {
        private _d = uiNamespace getVariable ["JANFU_pSettleD", displayNull];
        private _done = isNull _d || {diag_tickTime > (uiNamespace getVariable ["JANFU_pSettleUntil", 0])};
        if (uiNamespace getVariable ["JANFU_pKeepClosed", false]) then { uiNamespace setVariable ["BIS_DisplayInterrupt_isOptionsExpanded", false] };
        if (!isNull _d) then { [_d, 0, true, _done] call (uiNamespace getVariable "JANFU_pLayout") };
        if (_done) then { removeMissionEventHandler ["EachFrame", _thisEventHandler]; uiNamespace setVariable ["JANFU_pEF", -1]; };
    }]];
}];
// start with the Options list closed (CBA opens it by default)
uiNamespace setVariable ["BIS_DisplayInterrupt_isOptionsExpanded", false];
[_display, 0] call (uiNamespace getVariable "JANFU_pLayout");
[_display, true] call (uiNamespace getVariable "JANFU_pSettle");   // keep it closed while CBA finishes
// each Options click: CBA (or Arma) flips the open/closed state; re-place everything right after
(_display displayCtrl 101) ctrlAddEventHandler ["ButtonClick", {
    params ["_b"];
    private _d = ctrlParent _b;
    [_d, 0] call (uiNamespace getVariable "JANFU_pLayout");   // instant: CBA ignores clicks while Options is still moving
    [_d] call (uiNamespace getVariable "JANFU_pSettle");
}];
diag_log "[JANFU_Pause] layout applied";`;
  }

  // ---------------------------------------------------------------- pause.sqf
  function genPause(P, lay) {
    return String.raw`// ${P.addon.prefix} pause menu additions - generated by JANFU Menu Editor
params ["_display"];
if (isNull _display) exitWith {};
` + SQF_HELPERS + '\n\n' + (P.pause.enabled ? sqfElements(P, 'pause', lay, P.addon.prefix) + '\n\n' : '')
      + (headingOf(P).pic ? `// picture heading in place of Arma's GAME PAUSED title (placed by the layout below)
private _headPic = _display ctrlCreate ["RscPicture", 98795];
_headPic ctrlSetText ${q('\\' + P.addon.prefix + '\\data\\ui\\heading.paa')};
_headPic ctrlCommit 0;\n\n` : '')
      + (rsOf(P).on && ownWords(headingOf(P)) ? `// the title's own words (Arma's script may have written its text first)
(_display displayCtrl 523) ctrlSetText ${q(ownWords(headingOf(P)))};\n\n` : '')
      + (rsOf(P).on ? sqfPauseLayout(P) + '\n' : '');
  }

  // ---------------------------------------------------------------- menuMusicStop.sqf
  // Only stops the menu theme when a mission or the editor opens. It never touches any other sound
  // setting: the menu's quiet comes from the menu scene, which Arma ends (and undoes) by itself.
  function genMusicStop(P) {
    return String.raw`// Runs when a mission (RscDisplayMission) or the editor (RscDisplay3DEN) opens - generated by JANFU Menu Editor.
// Stops the menu theme if it is playing. Nothing else: no sound settings are changed here.
if ((uiNamespace getVariable ["JANFU_musicStart", -1]) >= 0) then {
    playMusic "";
    uiNamespace setVariable ["JANFU_musicStart", -1];
    diag_log "[JANFU_Menu] mission/editor opened: menu theme stopped";
};
`;
  }

  // ---------------------------------------------------------------- menu scene (scenes\menu.<World>)
  // Arma plays a map's "intro" scene behind the main menu. Ours mutes game sound and points the camera
  // at a dark, overcast night sky. Arma ends the scene - and resets the sound - when a mission or the
  // editor starts, so nothing here can carry into gameplay. One shared script, a mission file per map.
  const SCENE_WORLDS = ['VR', 'Altis', 'Stratis', 'Malden', 'Tanoa'];
  const sceneWorlds = (P) => [...new Set(SCENE_WORLDS.concat([P.world.start]))];
  const sceneOn = (P) => !P.world.scene || P.world.scene.on !== false;
  function genSceneScript(P) {
    return String.raw`// JANFU menu scene - generated by JANFU Menu Editor.
// Arma runs this as the map's intro scene behind the main menu, and ends it (resetting the sound)
// as soon as a mission or the editor starts, so nothing here reaches gameplay.
0 fadeSound 0;                                   // game sounds off (wind, sea, birds); music is its own channel
0 setOvercast 1; 0 setRain 0; 0 setFog 0; forceWeatherChange;   // heavy cloud: hides moon and stars
private _cam = "camera" camCreate [worldSize / 2, worldSize / 2, 1500];
_cam setVectorDirAndUp [[0, 0, 1], [0, 1, 0]];  // straight up into the night sky: nothing in view
_cam cameraEffect ["internal", "back"];
showCinemaBorder false;
cutText ["", "BLACK IN", 2];
[] spawn { uiSleep 0.05; showCinemaBorder false; };
diag_log format ["[JANFU_Menu] menu scene running on %1", worldName];
`;
  }
  function genSceneMission() {
    const intel = `
	class Intel
	{
		timeOfChanges = 1800;
		startWeather = 1; startWind = 0; startWaves = 0;
		forecastWeather = 1; forecastWind = 0; forecastWaves = 0;
		year = 2035; month = 1; day = 9; hour = 1; minute = 0;
	};`;
    const part = (name, seed) => `class ${name}
{
	addOns[] = {};
	addOnsAuto[] = {};
	randomSeed = ${seed};${intel}
};`;
    // night, overcast, no wind or waves, no units (no comments inside: Arma reads mission files raw)
    return `version = 12;
${part('Mission', 1)}
${part('Intro', 2)}
${part('OutroWin', 3)}
${part('OutroLoose', 4)}
`;
  }
  function genSceneInit(P) {
    return `// JANFU menu scene - generated by JANFU Menu Editor.\ncall compile preprocessFileLineNumbers "\\${P.addon.prefix}\\scenes\\menuScene.sqf";\n`;
  }

  // ---------------------------------------------------------------- config.cpp
  function genConfig(P, opts) {
    const pre = P.addon.prefix, M = P.main, H = M.hide;
    const call = (f) => `"[_this select 0] call (compileScript ['\\${pre}\\${f}']);"`;
    const L = [];
    L.push(`// ${pre} - generated by JANFU Menu Editor. Edit the project in the editor, not this file.
class CfgPatches
{
	class ${P.addon.patch}
	{
		name = ${q(pre + ' menus')};
		author = ${q(P.addon.author)};
		units[] = {};
		weapons[] = {};
		requiredVersion = 0.1;
		requiredAddons[] = {${(opts.pause && rsOf(P).on && !P.addon.requiredAddons.includes('cba_ui') ? P.addon.requiredAddons.concat(['cba_ui']) : P.addon.requiredAddons).map(q).join(',')}};
	};
};

class Extended_DisplayLoad_EventHandlers
{
	class RscDisplayMain
	{
		JANFU_Menu = ${call('menuLogo.sqf')};
	};`);
    if (P.music.include) L.push(`	class RscDisplayMission
	{
		JANFU_MusicStop = ${call('menuMusicStop.sqf')};
	};
	class RscDisplay3DEN
	{
		JANFU_MusicStop = ${call('menuMusicStop.sqf')};
	};`);
    if (opts.pause) L.push(`	class RscDisplayInterrupt
	{
		JANFU_Pause = ${call('pause.sqf')};
	};
	class RscDisplayMPInterrupt
	{
		JANFU_Pause = ${call('pause.sqf')};
	};`);
    L.push(`};

class RscStandardDisplay;
class RscDebugConsole;
class RscTitle;
class CA_Title;
class RscButtonMenu;
class RscVignette;
class RscControlsGroupNoScrollbars;
class RscActivePicture;
class RscText;
class RscControlsGroupNoHScrollbars;
class RscButton;
class RscPicture;${menuScreens(P).length ? '\nclass RscButtonMenuOK;\nclass RscButtonMenuCancel;\nclass RscListBox;\nclass RscListNBox;' : ''}
// centred one-line text used for titles
class JANFU_RscTextC: RscText
{
	style = 2;
	shadow = 0;
	colorBackground[] = {0, 0, 0, 0};
};
// invisible click area laid over the textured buttons
class JANFU_RscHit: RscButton
{
	text = "";
	colorText[] = {0,0,0,0};
	colorDisabled[] = {0,0,0,0};
	colorBackground[] = {0,0,0,0};
	colorBackgroundActive[] = {0,0,0,0};
	colorBackgroundDisabled[] = {0,0,0,0};
	colorFocused[] = {0,0,0,0};
	colorShadow[] = {0,0,0,0};
	colorBorder[] = {0,0,0,0};
	shadow = 0;
};
class RscDisplayMain: RscStandardDisplay
{
	class controlsBackground
	{
		class JANFU_Background: RscPicture
		{
			idc = 98750;
			text = "";
			x = "safezoneXAbs";
			y = "safezoneY";
			w = "safezoneWAbs";
			h = "safezoneH";
		};${(overlayOn(P, 'main') || scanOn(P, 'main')) ? '\n' + cfgLayers(P, 'main', '\t\t') : ''}
	};
	class controls
	{`);
    if (M.topBar.editor.show) L.push(`		class TitleSingleplayer;
		class JANFU_TitleEditor: TitleSingleplayer
		{
			idc = 98740;
			text = ${q(M.topBar.editor.label)};
			tooltip = ${q('Open the Eden editor on ' + M.topBar.editor.world)};
			action = "";
			onButtonClick = "";
			onMouseEnter = "";
			onMouseExit = "";
			onSetFocus = "";
			onKillFocus = "";
		};`);
    if (M.icons.recolor) L.push(`		class TitleSession: RscButton { colorText[] = ${cfgColor(M.icons.session)}; };
		class Exit: RscButton { colorText[] = ${cfgColor(M.icons.exit)}; };`);
    if (H.fowLogo) L.push(`		class LogoFOW: RscActivePicture { show = 0; };
		class FOW_version: RscText { show = 0; };`);
    if (H.modIcons) L.push(`		class InfoMods: RscControlsGroupNoHScrollbars { show = 0; };`);
    L.push(`	};
};`);
    if (opts.pause) L.push(cfgPause(P));
    L.push(cfgBackdrop(P, '\\' + P.addon.prefix + '\\data\\crest.paa'));
    if (sceneOn(P)) {
      const W = sceneWorlds(P);
      L.push(`
// Our own menu scene on these maps (quiet, dark). Arma ends it when a mission or the editor starts.
class CfgMissions
{
	class Cutscenes
	{
${W.map(w => `		class JANFU_Scene_${w} { directory = ${q(P.addon.prefix + '\\scenes\\menu.' + w)}; };`).join('\n')}
	};
};
class CfgWorlds
{
	initWorld = ${q(P.world.start)};
	demoWorld = ${q(P.world.start)};
	class CAWorld;
${W.map(w => `	class ${w}: CAWorld { cutscenes[] = {"JANFU_Scene_${w}"}; };`).join('\n')}
};`);
    } else {
      const scenes = P.world.vanillaScenes;
      L.push(`
class CfgWorlds
{
	initWorld = ${q(P.world.start)};
	demoWorld = ${q(P.world.start)};${scenes || P.world.start === 'VR' ? `
	class CAWorld;` : ''}${scenes ? `
	class Altis: CAWorld    { cutscenes[] = {"Altis_intro1"}; };
	class Stratis: CAWorld  { cutscenes[] = {"Stratis_intro1"}; };
	class Malden: CAWorld   { cutscenes[] = {"Malden_intro"}; };
	class Tanoa: CAWorld    { cutscenes[] = {"Tanoa_intro1"}; };` : ''}${P.world.start === 'VR' ? `
	class VR: CAWorld       { cutscenes[] = {}; };` : ''}
};`);
    }
    const uris = [...new Set(P.links.filter(l => l.label && (l.main || l.pause)).map(l => origin(l.url)).filter(Boolean))];
    if (uris.length) L.push(`
class CfgCommands
{
	allowedHTMLLoadURIs[] += {${uris.map(q).join(', ')}};
};`);
    if (P.music.include) L.push(`
class CfgMusic
{
	tracks[] = {};
	class JANFU_MenuTheme
	{
		name = "JANFU Menu Theme";
		sound[] = {"\\${pre}\\data\\music.ogg", ${n(P.music.volume || 1)}, 1};
		duration = ${Math.round(P.music.duration || 0)};
		musicClass = "Lead";
	};
};`);
    return L.join('\n') + '\n';
  }

  // ---------------------------------------------------------------- In Memoriam (fixed content from v37)
  const MEMORIAL = String.raw`// In Memoriam: crest button (bottom left) + window with player cards
private _mem = "\{{PRE}}\data\memorial\";
private _dx = {_this * _S * pixelW};
private _dy = {_this * _S * pixelH};
private _cWhite = [1, 1, 1, 1];
private _cBlue  = [0.49, 0.61, 1, 1];
private _cGrey  = [0.54, 0.58, 0.65, 1];
private _cQuote = [0.85, 0.86, 0.89, 1];
private _bx = _sx + (22 call _dx);
private _by = _sy + _sh - (70 call _dy);
private _mPic = ["RscPicture", -1, [_bx, _by, 48 call _dx, 48 call _dy]] call _mk;
_mPic ctrlSetText (_mem + "mem_btn.paa");
private _mTxt = ["RscText", -1, [_bx + (52 call _dx), _by + (14 call _dy), 140 call _dx, 20 call _dy]] call _mk;
_mTxt ctrlSetFont "PuristaSemibold";
_mTxt ctrlSetFontHeight (14 call _dy);
_mTxt ctrlSetText "IN MEMORIAM";
_mTxt ctrlSetTextColor [1, 1, 1, 0.85];
_mTxt ctrlCommit 0;
private _mHit = ["JANFU_RscHit", 98760, [_bx, _by, 190 call _dx, 48 call _dy]] call _mk;
_mHit setVariable ["JANFU_mem", [_mPic, _mTxt, _mem]];
_mHit ctrlAddEventHandler ["MouseEnter", {params ["_c"]; (_c getVariable "JANFU_mem") params ["_p", "_t", "_m"]; _p ctrlSetText (_m + "mem_btn_hot.paa"); _t ctrlSetTextColor [0.49, 0.61, 1, 1]}];
_mHit ctrlAddEventHandler ["MouseExit",  {params ["_c"]; (_c getVariable "JANFU_mem") params ["_p", "_t", "_m"]; _p ctrlSetText (_m + "mem_btn.paa");     _t ctrlSetTextColor [1, 1, 1, 0.85]}];
_mHit ctrlAddEventHandler ["ButtonClick", {(uiNamespace getVariable ["JANFU_memGrp", controlNull]) ctrlShow true}];
private _grp = _display ctrlCreate ["RscControlsGroupNoScrollbars", 98770];
_grp ctrlSetPosition [_sx, _sy, _sw, _sh];
_grp ctrlCommit 0;
uiNamespace setVariable ["JANFU_memGrp", _grp];
private _g = {
    params ["_cls", "_pos"];
    private _c = _display ctrlCreate [_cls, -1, _grp];
    _c ctrlSetPosition _pos;
    _c ctrlCommit 0;
    _c
};
private _W = 1120; private _H = 775;
private _wx = (_sw - (_W call _dx)) / 2;
private _wy = (_sh - (_H call _dy)) / 2;
private _box = {
    params ["_x0", "_y0", "_w", "_h", "_col"];
    private _c = ["RscText", [_wx + (_x0 call _dx), _wy + (_y0 call _dy), _w call _dx, _h call _dy]] call _g;
    _c ctrlSetText "";
    _c ctrlSetBackgroundColor _col;
    _c
};
private _txt = {
    params ["_x0", "_y0", "_w", "_fs", "_str", "_font", "_col"];
    private _c = ["RscText", [_wx + (_x0 call _dx), _wy + (_y0 call _dy), _w call _dx, (_fs * 1.35) call _dy]] call _g;
    _c ctrlSetFont _font;
    _c ctrlSetFontHeight (_fs call _dy);
    _c ctrlSetText _str;
    _c ctrlSetTextColor _col;
    _c ctrlCommit 0;
    _c
};
private _picG = {
    params ["_x0", "_y0", "_w", "_h", "_tex"];
    private _c = ["RscPicture", [_wx + (_x0 call _dx), _wy + (_y0 call _dy), _w call _dx, _h call _dy]] call _g;
    _c ctrlSetText _tex;
    _c
};
private _dim = ["RscText", [0, 0, _sw, _sh]] call _g;
_dim ctrlSetText "";
_dim ctrlSetBackgroundColor [0, 0, 0, 0.62];
private _blk = ["JANFU_RscHit", [0, 0, _sw, _sh]] call _g;
[-1, -1, _W + 2, _H + 2, [0.165, 0.184, 0.227, 1]] call _box;
[0, 0, _W, _H, [0.059, 0.067, 0.086, 0.98]] call _box;
[0, 0, _W, 64, [0.082, 0.094, 0.122, 1]] call _box;
[0, 64, _W, 2, [0.184, 0.337, 0.847, 1]] call _box;
[22, 12, 40, 40, _mem + "mem_btn.paa"] call _picG;
[74, 17, 260, 22, "IN MEMORIAM", "PuristaBold", _cWhite] call _txt;
[260, 23, 300, 12, "SEMPER DESIDERARI", "PuristaMedium", [1, 1, 1, 0.6]] call _txt;
private _cards = [
    ["Dieter", "ALPHARION", "mem_dieter.jpg",
        [["NAME", "Dieter J. Ostermann"], ["COUNTRY", "United States"], ["WITH JANFU", "2014 - 2022, Founder"], ["SERVICE", "Iowa National Guard, 34th ID"], ["LIFE", "1999 - 2022"]],
        ['"Beyond Brave." Founder of JANFU Tactical.', "Extremely decent, kind, and considerate", "to everyone."]],
    ["Jacob", "POLACK", "mem_jacob.jpg",
        [["NAME", "Jacob Sigfrid Carlson"], ["COUNTRY", "United States"], ["WITH JANFU", "2014 - 2021"], ["SERVICE", "SPC, U.S. Army, Fort Drum"], ["LIFE", "1997 - 2021"]],
        ["A true friend and a born storyteller.", "He lived every day to the fullest, and", "he was always there to listen."]],
    ["Abra", "BERND", "mem_bernd.jpg",
        [["NAME", 'Nicholas "Bernd" Buck'], ["COUNTRY", "Germany"], ["WITH JANFU", "2015 - 2017"], ["LIFE", "1987 - 2017"]],
        ['"The Good German." Holy Memeguardian,', "serious sometimes, but only when you", "were not listening."]]
];
{
    _x params ["_first", "_user", "_photo", "_rows", "_quote"];
    private _cx = 24 + _forEachIndex * (342 + 23);
    private _cy = 88;
    [_cx - 1, _cy - 1, 344, 639, [0.149, 0.173, 0.22, 1]] call _box;
    [_cx, _cy, 342, 637, [0.086, 0.102, 0.133, 1]] call _box;
    [_cx, _cy, 342, 342, _mem + _photo] call _picG;
    [_cx, _cy + 342, 342, 3, [0.184, 0.337, 0.847, 1]] call _box;
    private _by0 = _cy + 359;
    [_cx + 18, _by0, 306, 30, _first, "PuristaBold", _cWhite] call _txt;
    [_cx + 18, _by0 + 40, 306, 14, _user, "PuristaSemibold", _cBlue] call _txt;
    {
        _x params ["_k", "_v"];
        [_cx + 18,  _by0 + 72 + _forEachIndex * 21, 100, 12, _k, "PuristaSemibold", _cGrey] call _txt;
        [_cx + 118, _by0 + 71 + _forEachIndex * 21, 214, 14, _v, "PuristaMedium", _cWhite] call _txt;
    } forEach _rows;
    [_cx + 18, _by0 + 187, 306, 1, [0.149, 0.173, 0.22, 1]] call _box;
    {
        [_cx + 18, _by0 + 199 + _forEachIndex * 21, 306, 14, _x, "PuristaLight", _cQuote] call _txt;
    } forEach _quote;
} forEach _cards;
private _ftc = ["RscStructuredText", [_wx, _wy + (739 call _dy), _W call _dx, 22 call _dy]] call _g;
_ftc ctrlSetStructuredText parseText "<t align='center' font='PuristaMedium' color='#8c8c8c'>FOREVER  PART  OF  JANFU  TACTICAL</t>";
private _xT = [_W - 50, 18, 30, 22, "X", "PuristaMedium", [1, 1, 1, 0.75]] call _txt;
private _xH = ["JANFU_RscHit", [_wx + ((_W - 58) call _dx), _wy + (10 call _dy), 44 call _dx, 44 call _dy]] call _g;
_xH setVariable ["JANFU_x", _xT];
_xH ctrlAddEventHandler ["MouseEnter", {params ["_c"]; (_c getVariable "JANFU_x") ctrlSetTextColor [0.49, 0.61, 1, 1]}];
_xH ctrlAddEventHandler ["MouseExit",  {params ["_c"]; (_c getVariable "JANFU_x") ctrlSetTextColor [1, 1, 1, 0.75]}];
uiNamespace setVariable ["JANFU_memRects", [
    [_sx + _wx, _sy + _wy, _W call _dx, _H call _dy],
    [_sx + _wx + ((_W - 64) call _dx), _sy + _wy + (4 call _dy), 60 call _dx, 56 call _dy]
]];
private _close = {
    getMousePosition params ["_mx", "_my"];
    (uiNamespace getVariable ["JANFU_memRects", []]) params [["_win", [0,0,0,0]], ["_xr", [0,0,0,0]]];
    private _in = {
        params ["_r"];
        (_mx >= (_r select 0)) && {_mx <= (_r select 0) + (_r select 2)} && {_my >= (_r select 1)} && {_my <= (_r select 1) + (_r select 3)}
    };
    if (([_xr] call _in) || {!([_win] call _in)}) then {
        (uiNamespace getVariable ["JANFU_memGrp", controlNull]) ctrlShow false;
    };
};
uiNamespace setVariable ["JANFU_memClose", _close];
_xH ctrlAddEventHandler ["ButtonClick", {call (uiNamespace getVariable "JANFU_memClose")}];
_blk ctrlAddEventHandler ["ButtonClick", {call (uiNamespace getVariable "JANFU_memClose")}];
_grp ctrlShow false;
_display displayAddEventHandler ["KeyDown", {
    params ["_d", "_key"];
    private _w = uiNamespace getVariable ["JANFU_memGrp", controlNull];
    if (_key == 1 && {!isNull _w} && {ctrlShown _w}) then { _w ctrlShow false; true } else { false };
}];`;

  // Validate a project; returns a list of {level, msg}
  function check(P) {
    const out = [];
    if (!/^[A-Za-z0-9_]+$/.test(P.addon.prefix)) out.push({ level: 'error', msg: 'Addon prefix may only use letters, numbers and _ .' });
    const d = P.main.deploy;
    if (d.show && (!d.host || !(d.port > 0))) out.push({ level: 'error', msg: 'DEPLOY needs a server address and port.' });
    P.links.forEach((l, i) => { if ((l.main || l.pause) && l.label && !origin(l.url)) out.push({ level: 'error', msg: `Link "${l.label}" has no valid web address (start it with https://).` }); });
    if (!P.backgrounds.length) out.push({ level: 'warn', msg: 'No background images: the menu will show the world behind it.' });
    if (P.music.include && !(P.music.duration > 0)) out.push({ level: 'error', msg: 'The menu music file is missing or could not be read.' });
    if (d.show && d.password) out.push({ level: 'info', msg: 'The server password is stored in plain text inside the PBO.' });
    return out;
  }

  const Gen = { DESIGN_W, DESIGN_H, defaultProject, layout, genConfig, genMenu, genPause, genMusicStop, genSceneScript, genSceneMission, genSceneInit, sceneWorlds, sceneOn, cfgPause, cfgBackdrop, check, slug,
    SCREENS, BACKDROP_DISPLAYS, MENU_THEMES, menusOf, matchedLook, PAUSE_TEXT, PAUSE_KEYS, PAUSE_LABELS, headingData, headingOf, HEAD_PICS, textured, rsOf, overlayOn, scanOn, overlayBox, OVERLAYS, OVERLAY_GROUPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = Gen; else root.Gen = Gen;
})(typeof window !== 'undefined' ? window : globalThis);
