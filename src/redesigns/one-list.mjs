import {readFileSync} from 'node:fs';
import {icon} from './concepts.mjs';

// The same marks as the One inbox page, so a changed logo changes in both.
const inbox=readFileSync(new URL('../../public/inbox/index.html',import.meta.url),'utf8');
const symbol=id=>{
  const found=inbox.match(new RegExp(`<symbol id="n-${id}"[\\s\\S]*?</symbol>`))?.[0];
  if(!found)throw Error('Missing network mark for '+id);
  return found.replace(`id="n-${id}"`,`id="ol-${id}"`);
};

// App, mark, face, sender, message, time and unread count. A number is a
// face from the design studio. Anything else is drawn as initials.
const apps=[
  ['Telegram','telegram',6,'Alex Kim','are you coming tonight?','11:38 PM',1],
  ['WhatsApp','whatsapp','WC','Weekend crew','tent is packed','11:21 PM',14],
  ['Instagram','instagram',0,'Maya Chen','Sounds good, see you at 7!','10:02 PM',3],
  ['Texts','texts','D','Dad','Call me when you land','9:47 PM',1],
  ['Discord','discord',1,'Sam Rivera','one more round?','9:15 PM',6],
  ['Signal','signal',2,'Zoe Ellis','sent you the photos','8:30 PM',2],
  ['Messenger','messenger',5,'Ella Brooks','happy birthday, love!','6:12 PM',5],
  ['X','x',4,'David Park','that thread is wild','4:05 PM',9],
];
const net=id=>`<svg class="ol-net" aria-hidden="true"><use href="#ol-${id}"/></svg>`;
const glyph=id=>`<svg class="ol-i" aria-hidden="true"><use href="/mock/icons.svg#${id}"/></svg>`;
const face=who=>typeof who==='number'
  ? `<img src="/design/faces/${who}.jpg" width="120" height="120" loading="lazy" decoding="async" alt="">`
  : `<b>${who}</b>`;

const card=([app,mark,who,name,text,time,unread],i)=>`
      <div class="ol-card" data-net="${mark}" style="--i:${i}"><div class="ol-float"><div class="ol-shell"></div>
        <div class="ol-bar"><span class="ol-tile">${net(mark)}</span><span>${app}</span><i>${unread}</i></div>
        <div class="ol-row"><span class="ol-face">${face(who)}<span class="ol-badge">${net(mark)}</span></span>
          <span class="ol-text"><span><strong>${name}</strong><time>${time}</time></span><span><span>${text}</span><i></i></span></span></div>
        <div class="ol-reply">Reply</div></div></div>`;

const rail=`<div class="ol-rail">
          <span class="ol-logo"><img src="/art/uplink-logo.webp" width="1200" height="918" loading="lazy" alt=""><i>${apps.length-1}</i></span>
          <span class="ol-spark">${glyph('sparkles')}</span>
          <span class="ol-folder">${glyph('folder-open')}<b>LS</b><b>OL</b></span>
          <span class="ol-places">${glyph('users')}${icon('wallet')}${icon('puzzle')}${glyph('plus')}</span>
          <span class="ol-me">${icon('circle-user')}</span>${glyph('settings')}
        </div>`;
const list=`<div class="ol-list">
          <div class="ol-title"><b>Messages</b>${glyph('ellipsis')}${icon('pencil')}</div>
          <div class="ol-search">${glyph('search')}<span>Search messages</span><kbd>Cmd+K</kbd></div>
          <div class="ol-filters"><span class="ol-kinds"><span>${glyph('message-circle')}</span><span>${glyph('key-round')}</span></span>
            <span class="ol-nets">${['whatsapp','signal','telegram','messenger','instagram','x','discord'].map(id=>`<span data-net="${id}">${net(id)}</span>`).join('')}</span>${glyph('funnel')}</div>
          <small>Recent</small>
        </div>`;
const [,telegram,alex,name]=apps[0];
const chat=`<div class="ol-chat">
          <div class="ol-head"><span class="ol-face" data-net="${telegram}">${face(alex)}<span class="ol-badge">${net(telegram)}</span></span><span><strong>${name}</strong><small>Telegram</small></span>${glyph('settings')}</div>
          <div class="ol-thread"><small>Today</small>
            <p>hey! long time</p><time>11:31 PM</time>
            <p class="is-mine">I know, how have you been?</p><time class="is-mine">11:34 PM ${glyph('check-check')}</time>
            <p>good! there’s a thing at the park later</p><p>are you coming tonight?</p><time>11:38 PM</time>
            <div class="ol-quick"><span>👍</span><span>On my way</span><span>Not tonight</span></div></div>
          <div class="ol-composer"><div>${glyph('plus')}<span>Message</span>${glyph('smile')}${glyph('sticker')}${glyph('mic')}<b>${glyph('send')}</b></div></div>
        </div>`;

// The finished list is the markup, so the picture is whole without a script
// or with reduced motion. one-list.js scatters it before it scrolls into view.
export const oneList=()=>`<section class="ol" id="one-list" aria-labelledby="ol-title" data-one-list data-state="list">
    <svg width="0" height="0" aria-hidden="true" class="ol-marks"><defs>${apps.map(([,mark])=>symbol(mark)).join('')}</defs></svg>
    <div class="ol-copy">
      <h2 id="ol-title">Eight apps. <em>One list.</em></h2>
      <p>Read and answer them all from Uplink. Your friends keep the apps they have.</p>
      <p class="u-sr">Works with ${apps.slice(0,-1).map(([app])=>app==='Texts'?'text messages':app).join(', ')} and ${apps.at(-1)[0]}.</p>
      <div class="ol-switch" role="group" aria-label="Compare" hidden>
        <button type="button" data-show="pile" aria-pressed="false">Before</button>
        <button type="button" data-show="list" aria-pressed="true">With Uplink</button>
      </div>
    </div>
    <div class="ol-stage" aria-hidden="true" data-nosnippet inert>
      <div class="ol-window">
        ${rail}
        ${list}
        ${chat}
      </div>${apps.map(card).join('')}
    </div>
    <div class="ol-foot">
      <a href="/inbox/#network-support">${icon('laptop')}See what works on your device</a>
      <button class="ol-pause" type="button" aria-label="Pause the animation" title="Pause the animation" aria-pressed="false" hidden>
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M6 3v14M14 3v14" stroke="currentColor" stroke-width="2.5"/></svg>${icon('play')}
      </button>
    </div>
  </section>`;
