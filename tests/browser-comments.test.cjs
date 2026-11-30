const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../docs/product-spec-config/model.js');
const setup=()=>{const s=M.seedTemplates(),g=s.groups[0],c=g.children[0],t=s.templates.find(t=>t.id!==g.defaultTemplateId);return{s,g,c,t};};
test('line configuration can promote any specification to the only primary',()=>{const{s,g,c,t}=setup();const next=M.configureLine(s,c.id,[g.defaultTemplateId,t.id],t.id);assert.equal(next.groups[0].children[0].primaryTemplateId,t.id);assert.deepEqual(next.groups[0].children[0].templateIds,[g.defaultTemplateId,t.id]);assert.equal(s.groups[0].children[0].primaryTemplateId,g.defaultTemplateId);});
test('adding another specification keeps the existing primary',()=>{const{s,g,c,t}=setup();const next=M.configureLine(s,c.id,[g.defaultTemplateId,t.id],g.defaultTemplateId);assert.equal(next.groups[0].children[0].primaryTemplateId,g.defaultTemplateId);assert(next.groups[0].children[0].templateIds.includes(t.id));});
test('a specification outside the associated set cannot become primary and the original state stays unchanged',()=>{const{s,g,c,t}=setup();const before=JSON.stringify(s);assert.throws(()=>M.configureLine(s,c.id,[g.defaultTemplateId],t.id),/主模板/);assert.equal(JSON.stringify(s),before);});
test('auto-generated internal field identifiers are unique, valid and stable on save',()=>{const{s,t}=setup(),fields=[];for(let i=0;i<80;i++){const f=M.newField(fields,'basic');f.name='字段'+i;fields.push(f);}assert.equal(new Set(fields.map(f=>f.key.toLowerCase())).size,80);assert(fields.every(f=>/^[A-Za-z][A-Za-z0-9_]*$/.test(f.key)));const next=M.saveSpec(s,{...t,fields});assert.deepEqual(next.templates.find(x=>x.id===t.id).fields.map(f=>f.key),fields.map(f=>f.key));});
test('attachment type supports field validation without file defaults',()=>{assert.equal(M.TYPES.attachment,'上传附件');const f=M.field('basic','技术资料','technical_file','attachment',true);assert.deepEqual(M.validate([f]),[]);f.value='old.docx';assert(M.validate([f]).some(e=>e.message.includes('默认')));});
test('attachment accepts all four Office extensions case-insensitively including exact 90 MiB boundary',()=>{for(const name of ['资料.xls','资料.xlsx','报告.doc','REPORT.DOCX','说明书.PDF'])assert.equal(M.validateAttachment({name,size:90*1024*1024}),'');assert.equal(M.ATTACHMENT_MAX_BYTES,90*1024*1024);assert.equal(M.IMAGE_MAX_BYTES,20*1024*1024);});
test('attachment rejects disallowed extensions, disguised suffixes and invalid sizes',()=>{for(const name of ['a.exe','a.docx.exe','a.pdf.exe','a.xlsm','a','a.xlsx.'])assert.match(M.validateAttachment({name,size:1}),/Excel|Word|PDF/);assert.match(M.validateAttachment({name:'a.xlsx',size:90*1024*1024+1}),/90/);for(const size of [-1,NaN,Infinity,undefined])assert.match(M.validateAttachment({name:'a.doc',size}),/大小/);});

test('image upload accepts listed extensions case-insensitively and enforces 20 MiB and quantity',()=>{assert.equal(M.TYPES.image,'上传图片');for(const name of ['a.jpg','a.jpeg','a.png','A.JPG','B.JPEG','C.PNG'])assert.equal(M.validateImageFile({name,size:20*1024*1024}),'');assert.match(M.validateImageFile({name:'a.jpg',size:20*1024*1024+1}),/20/);for(const name of ['a.gif','a.webp','a.jpg.exe','a.png.txt','a'])assert.match(M.validateImageFile({name,size:1}),/jpg/);assert.equal(M.validateImageSelection([{name:'a.jpg',size:1},{name:'b.PNG',size:1}],2),'');assert.match(M.validateImageSelection([{name:'a.jpg',size:1},{name:'b.jpg',size:1},{name:'c.jpg',size:1}],2),/最多上传 2/);const field=M.field('cert','产品图片','product_image','image',false);field.maxCount=3;assert.deepEqual(M.validate([field]),[]);field.maxCount=0;assert(M.validate([field]).some(e=>e.message.includes('数量')));});
const combo=(kinds,formats={})=>({...M.field('cert','认证材料','certificate_or_reason','anyfill',true),anyFillKinds:kinds,anyFillFormats:formats});
const file=name=>({name,size:1024});
test('任填组合只能选择两个不同的有效控件，上传文件与图片必须各有格式规则',()=>{
  for(const kinds of [[],['text'],['text','file','image'],['text','text'],['text','other']])assert.match(M.validate([combo(kinds)])[0].message,/恰好选择两项|选择一种上传方式/);
  for(const kind of ['file','image'])assert.match(M.validate([combo(['text',kind])])[0].message,/格式/);
  assert.match(M.validate([combo(['text','file'],{file:'pdf,*'})])[0].message,/扩展名/);
  assert.match(M.validate([combo(['text','image'],{image:'png,pdf'})])[0].message,/图片格式/);
  const kinds=['text','file','image','unrestricted'];
  for(let i=0;i<kinds.length;i++)for(let j=i+1;j<kinds.length;j++)assert.deepEqual(M.validate([combo([kinds[i],kinds[j]],{file:'PDF、DOC',image:'JPG、PNG'})]),[]);
});
test('任填组合只校验选中的入口，扩展名精确匹配、不区分大小写',()=>{
  const f=combo(['text','file'],{file:' .PDF、DOC, pdf\n'});
  assert.deepEqual(M.anyFillConfig(f).formats.file,['.pdf','.doc']);
  assert.equal(M.validateAnyFill(f,{text:'  '}).ok,false);
  assert.equal(M.validateAnyFill(f,{text:'说明'}).ok,true);
  assert.equal(M.validateAnyFill(f,{file:[file('书.PDF')]}).ok,true);
  for(const name of ['书.docx','书.pdf.exe','书'])assert.equal(M.validateAnyFill(f,{file:[file(name)]}).ok,false);
  assert.equal(M.validateAnyFill(f,{image:[file('合规.png')],unrestricted:[file('书.pdf')]}).ok,false);
  assert.equal(M.validateAnyFill({...f,required:false}).ok,true);
});
test('文件和图片规则分别生效；不限格式可接收无扩展名文件但仍限制大小和数量',()=>{
  const f=combo(['image','file'],{image:'png',file:'doc'});
  assert.equal(M.validateAnyFill(f,{image:[file('a.PNG')]}).ok,true);
  assert.equal(M.validateAnyFill(f,{image:[file('a.jpg')],file:[file('a.png')]}).ok,false);
  assert.equal(M.validateAnyFill(f,{file:[file('a.doc')]}).ok,true);
  assert.equal(M.validateAnyFill(f,{image:[{name:'a.png',size:M.IMAGE_MAX_BYTES+1}]}).ok,false);
  assert.equal(M.validateAnyFill(f,{image:Array(6).fill(file('a.png'))}).ok,false);
  const any=combo(['text','unrestricted']);
  assert.equal(M.validateAnyFill(any,{unrestricted:[file('README')]}).ok,true);
  assert.equal(M.validateAnyFill(any,{unrestricted:[{name:'large.zip',size:M.ATTACHMENT_MAX_BYTES+1}]}).ok,false);
  assert.equal(M.validateAnyFill(any,{unrestricted:[file('a'),file('b')]}).ok,false);
});
test('旧组合默认兼容为文本加上传文件，示例不参与校验且不再保存和复制',()=>{
  const s=M.seedTemplates(),t=s.templates[0],f={...M.field('cert','认证材料','example_cert','anyfill',true),example:'示'.repeat(201)};
  assert.deepEqual(M.anyFillConfig(f).kinds,['text','file']);
  assert.equal(M.validateAnyFill(f,{file:[file('a.pdf')]}).ok,true);
  const saved=M.saveSpec(s,{...t,fields:[f]}).templates.find(x=>x.id===t.id).fields[0];
  assert.equal(saved.example,undefined);assert.equal(M.cloneFields([f])[0].example,undefined);assert.equal(f.example.length,201);
});
