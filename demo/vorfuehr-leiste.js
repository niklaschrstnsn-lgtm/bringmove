/* Vorführ-App: Knopf am rechten Rand zum Wechseln der Rolle. Wird von build.mjs --vorfuehren in die Startseite eingesetzt. */
var box=document.createElement('div');box.id='bm-show';
var list=document.createElement('div');list.className='bm-list';
function add(parent,text,cls,fn){var x=document.createElement('button');x.type='button';x.textContent=text;if(cls)x.className=cls;x.onclick=fn;parent.appendChild(x);return x;}
function again(){try{history.replaceState(null,'',home);}catch(e){}location.reload();}
function as(who){return function(){window.BringMoveDemo.signIn(who).then(function(ok){if(ok)again();});};}
add(list,'Als Kundin ansehen','',as('kunde'));
add(list,'Als Kurier ansehen','',as('kurier'));
add(list,'Als Geschäft ansehen','',as('laden'));
add(list,'Alles neu starten','',function(){window.BringMoveDemo.reset().then(function(){try{localStorage.removeItem('bringmove.token')}catch(e){}again();});});
box.appendChild(list);
add(box,'Vorführen','bm-open',function(){box.classList.toggle('on');});
document.body.appendChild(box);
// Während der Navigation und über offenen Fenstern steht der Knopf nicht im Weg
setInterval(function(){box.style.display=location.pathname.indexOf('/nav/')>=0||document.querySelector('[data-testid="sheet-overlay"]')?'none':'';},500);
