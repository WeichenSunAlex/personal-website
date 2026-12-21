const button=document.querySelector('#menu-toggle'),menu=document.querySelector('#mobile-menu');
menu.replaceChildren(...[...document.querySelectorAll('.home-links a')].map(a=>a.cloneNode(true)));
function disclosure(show){
 menu.hidden=!show;button.firstChild.nodeValue=show?'Close ':'Menu ';button.setAttribute('aria-expanded',String(show));
 document.body.classList.toggle('menu-open',show);
 if(show)menu.querySelector('a').focus();
}
button.onclick=()=>disclosure(menu.hidden);
menu.onclick=()=>disclosure(false);
document.querySelector('#home').addEventListener('click',()=>disclosure(false));
addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){disclosure(false);button.focus()}});
addEventListener('hashchange',()=>disclosure(false));
matchMedia('(min-width:901px)').addEventListener('change',()=>disclosure(false));
document.querySelector('#discover').onclick=()=>document.querySelector('#explode').click();
const clock=document.querySelector('.locator time');
const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function updateTime(){clock.textContent=format.format(new Date())}
updateTime();setInterval(updateTime,15000);
const nav=document.querySelector('.section-nav');
function revealLink(){
 const a=nav.querySelector('[aria-current=page]')||nav.querySelector('.active');if(!a)return;
 const x=a.getBoundingClientRect(),n=nav.getBoundingClientRect();
 if(x.right>n.right-15||x.left<n.left+15)nav.scrollLeft+=x.left-n.left-(n.width-x.width)/2;
}
document.addEventListener('archive:entered',revealLink);
addEventListener('resize',revealLink);
