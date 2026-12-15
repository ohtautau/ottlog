import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
const origin=process.env.OTTLOG_PARITY_ORIGIN||'http://127.0.0.1:3017';
if(!/^http:\/\/(127\.0\.0\.1|localhost):3017$/.test(origin))throw Error('Use isolated candidate 3017');
const out='test-results/memo-markdown';await fs.mkdir(out,{recursive:true});
const body='## 必带\n- [ ] **护照**、身份证\n- [x] 手机\n  - [ ] 充电线\n\n## 选带\n- [ ] [雨伞][ref]\n\n```md\n- [ ] 代码示例\n```\n\n[ref]: https://example.com';
const note=(id,title,content)=>({id,title,body:content,color:'sand',tags:[],pinned:false,images:[],createdAt:'2026-12-15T00:00:00Z',updatedAt:'2026-12-15T00:00:00Z'});
const browser=await chromium.launch();
try{for(const [width,height] of [[1440,900],[390,844],[320,667],[390,440]]){
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,serviceWorkers:'block'}),page=await context.newPage(),writes=[],errors=[];
 let owner='md-fixture';const notes={version:1,notes:[note('travel','旅行清单',body),note('unrelated','其他便签','原内容'),note('long','长清单','## 清单\n'+Array.from({length:29},(_,i)=>`- [ ] 物品${i+1}`).join('\n'))]};
 const states={'md-fixture':notes,'md-other':{version:1,notes:[]}};
 notes.notes[0].checklist=[{id:'native-done',title:'原生已完成',completed:true},{id:'native-open',title:'原生未完成',completed:false}];
 await page.addInitScript(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(window.__markdownFail&&key.startsWith('ottlog-tool-v1:')&&key.endsWith(':memos'))throw Error('isolated storage failure');return set.call(this,key,value);};});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname.startsWith('/api/account/'))return route.fulfill({json:{authenticated:true,userName:owner,csrfToken:'fixture'}});
  if(url.pathname.startsWith('/api/')){
   if(req.method()!=='GET'){expect(url.pathname).toBe('/api/personal-tools/memos');states[owner]=structuredClone(req.postDataJSON().data);writes.push({owner,data:structuredClone(states[owner])});}
   return route.fulfill({json:{data:url.pathname==='/api/personal-tools/memos'?states[owner]:null,enabled:false,reminders:[]}});
  }
  if(url.origin!==origin&&!['data:','blob:'].includes(url.protocol))return route.abort();return route.continue();
 });
 page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/memos');
 const card=page.getByRole('button',{name:'编辑便签：旅行清单',exact:true});await expect(card).toBeVisible();
 await expect(card.locator('h2').first()).toHaveText('必带');await expect(card.locator('strong')).toHaveText('护照');
 expect(await card.locator('button,a,input').count()).toBe(0);for(const text of await card.locator('li').allTextContents())expect(text).not.toContain('[ ]');
 const previewBounds=await card.locator('.memo-note-body').boundingBox();expect(previewBounds.height).toBeLessThanOrEqual(73);
 const firstRows=await card.locator('li').evaluateAll(nodes=>nodes.filter(n=>n.parentElement.tagName==='UL'&&n.parentElement.parentElement.tagName!=='LI').slice(0,2).map(n=>{const range=document.createRange();range.selectNodeContents(n.firstChild);return range.getBoundingClientRect().toJSON();}));
 for(const row of firstRows)expect(row.bottom).toBeLessThanOrEqual(previewBounds.y+previewBounds.height+1);
 await page.screenshot({path:`${out}/${width}-${height}-cards.png`});
 expect(writes).toEqual([]);await card.click();
 const editor=page.locator('.document-editor-sheet'),preview=editor.locator('.memo-body-preview'),toggle=editor.getByRole('button',{name:'便签 Markdown 预览',exact:true});
 await expect(toggle).toHaveAttribute('aria-pressed','true');await expect(preview.locator('.markdown-task-toggle')).toHaveCount(4);
 await expect(editor.getByRole('progressbar',{name:'清单完成进度'})).toHaveAttribute('aria-valuemax','6');
 await expect(editor.getByRole('progressbar',{name:'清单完成进度'})).toHaveAttribute('aria-valuenow','2');
 await expect(preview.locator('pre')).toContainText('- [ ] 代码示例');
 const passport=preview.getByRole('button',{name:'勾选：护照、身份证',exact:true});await passport.scrollIntoViewIfNeeded();
 const box=await passport.boundingBox();expect(box.width).toBeGreaterThanOrEqual(40);expect(box.height).toBeGreaterThanOrEqual(40);
 if(width<600)await passport.tap();else{await passport.focus();await passport.press('Space');}
 await expect(toggle).toHaveAttribute('aria-pressed','true');await expect(preview.getByRole('button',{name:'取消勾选：护照、身份证',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(preview.locator('.markdown-task-completed [style*="line-through"]').first()).toBeVisible();
 await expect.poll(()=>states['md-fixture'].notes[0].body).toBe(body.replace('- [ ] **护照**','- [x] **护照**'));
 expect(states['md-fixture'].notes[0].id).toBe('travel');expect(states['md-fixture'].notes[1]).toEqual(notes.notes[1]);
 await preview.getByRole('button',{name:'勾选：充电线',exact:true}).click();await preview.getByRole('button',{name:'取消勾选：手机',exact:true}).click();
 const changed=body.replace('- [ ] **护照**','- [x] **护照**').replace('- [x] 手机','- [ ] 手机').replace('- [ ] 充电线','- [x] 充电线');
 await expect.poll(()=>states['md-fixture'].notes[0].body).toBe(changed);
 await toggle.click();await expect(editor.getByRole('textbox',{name:'便签内容',exact:true})).toHaveValue(changed);await toggle.click();
 if(width===1440){
  await page.evaluate(()=>window.__markdownFail=true);await preview.getByRole('button',{name:'勾选：雨伞',exact:true}).click();
  await expect(preview.getByRole('button',{name:'取消勾选：雨伞',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(editor.getByRole('button',{name:'重试',exact:true})).toBeVisible({timeout:10000});
  await page.evaluate(()=>window.__markdownFail=false);await editor.getByRole('button',{name:'重试',exact:true}).click();
  await expect.poll(()=>states['md-fixture'].notes[0].body).toBe(changed.replace('- [ ] [雨伞]','- [x] [雨伞]'));
  expect(states['md-fixture'].notes).toHaveLength(3);
 }
 await page.screenshot({path:`${out}/${width}-${height}-editor.png`});
 await page.keyboard.press('Escape');await expect(editor).toHaveCount(0);await page.reload();await card.click();
 await expect(page.getByRole('button',{name:'取消勾选：充电线',exact:true})).toHaveAttribute('aria-pressed','true');
 if(width===1440)await page.evaluate(()=>window.__markdownFail=true);
 await editor.getByRole('button',{name:'取消全部勾选',exact:true}).click();
 await expect(editor.getByRole('progressbar',{name:'清单完成进度'})).toHaveAttribute('aria-valuenow','0');
 await expect(editor.getByRole('button',{name:'取消全部勾选',exact:true})).toBeDisabled();
 await expect(preview.locator('.markdown-task-toggle[aria-pressed="true"]')).toHaveCount(0);
 if(width===1440){await expect(editor.getByRole('button',{name:'重试',exact:true})).toBeVisible({timeout:10000});await page.evaluate(()=>window.__markdownFail=false);await editor.getByRole('button',{name:'重试',exact:true}).click();}
 await expect.poll(()=>states['md-fixture'].notes[0].body).toBe(body.replace('- [x] 手机','- [ ] 手机'));
 expect(states['md-fixture'].notes[0].checklist).toEqual(notes.notes[0].checklist.map(row=>({...row,completed:false})));
 await page.keyboard.press('Escape');await page.reload();await card.click();
 await expect(editor.getByRole('progressbar',{name:'清单完成进度'})).toHaveAttribute('aria-valuenow','0');
 await page.keyboard.press('Escape');
 if(width>=390&&height>600){
  await page.getByRole('button',{name:'创建便签',exact:true}).click();const composer=page.locator('.entry-composer');
  await composer.getByRole('textbox',{name:'便签标题',exact:true}).fill('新建Markdown');
  await composer.getByRole('textbox',{name:'便签内容',exact:true}).fill('## 新清单\n- [ ] 新事项');
  await composer.getByRole('button',{name:'便签 Markdown 预览',exact:true}).click();
  await composer.getByRole('button',{name:'勾选：新事项',exact:true}).click();
  await expect.poll(()=>states['md-fixture'].notes.find(n=>n.title==='新建Markdown')?.body).toBe('## 新清单\n- [x] 新事项');
  expect(states['md-fixture'].notes.filter(n=>n.title==='新建Markdown')).toHaveLength(1);
  expect(states['md-fixture'].notes.find(n=>n.title==='新建Markdown').checklist).toBeUndefined();
  await composer.getByRole('button',{name:'取消全部勾选',exact:true}).click();
  await expect.poll(()=>states['md-fixture'].notes.find(n=>n.title==='新建Markdown')?.body).toBe('## 新清单\n- [ ] 新事项');
  await page.keyboard.press('Escape');await expect(composer).toHaveCount(0);
 }
 await page.getByRole('button',{name:'编辑便签：长清单',exact:true}).click();
 await expect(editor.locator('.markdown-task-toggle')).toHaveCount(29);await editor.getByRole('button',{name:'勾选：物品29',exact:true}).click();
 await expect.poll(()=>states['md-fixture'].notes.find(n=>n.id==='long').body.endsWith('- [x] 物品29')).toBe(true);
 await editor.getByRole('button',{name:'取消全部勾选',exact:true}).click();
 await expect.poll(()=>states['md-fixture'].notes.find(n=>n.id==='long').body.includes('[x]')).toBe(false);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 owner='md-other';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(editor).toHaveCount(0,{timeout:15000});
 expect(writes.every(write=>write.owner==='md-fixture')).toBe(true);expect(errors).toEqual([]);await context.close();
 console.log(`PASS ${width}x${height}: formatted cards, native task toggles, source-only autosave, reload, keyboard/touch, nested/code lists, 29 rows and owner isolation`);
}}finally{await browser.close();}
