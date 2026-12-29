const types=['空位','三层货架','托盘','立柱','规划通道']
const sample=()=>Array.from({length:40},(_,i)=>[1,5,7].includes(i%8)?4:Math.floor(i/8)%2?0:1)
let layout=sample(),version=0,tool=-1,focusCell=-1,startCell=-1,undoStack=[]
function structures(){
 return layout.map((kind,i)=>({kind,id:i,x:2+2*(i%8),y:1.8+1.6*Math.floor(i/8)})).filter(o=>o.kind)
}
function refresh(){
 $('floor').innerHTML=layout.map((n,i)=>'<button class="unit k'+n+(i===focusCell?' focused':'')+'" data-i="'+i+'" title="'+types[n]+' · '+(i+1)+'">'+['','▥','▦','▪','↓→'][n]+'</button>').join('')
 $('undo').disabled=!undoStack.length
 $('stats').textContent=layout.filter(k=>k===1).length+' 组货架 · '+layout.filter(k=>k===2).length+' 个托盘'
 const i=focusCell
 $('inspect').textContent=i<0?'选择设备查看位置':types[layout[i]]+'　X '+(2+2*(i%8))+' m · Y '+(1.8+1.6*Math.floor(i/8)).toFixed(1)+' m'
}
function commit(next){
 if(next.join()==layout.join()){refresh();return}
 undoStack.push(layout);if(undoStack.length>100)undoStack.shift()
 layout=next;version++;refresh();setup()
}
function editMode(edit){
 pause();$('plan').hidden=!edit;$('edit').classList.toggle('on',edit);$('preview').classList.toggle('on',!edit)
 $('play').disabled=edit||!!run.empty
 $('home').disabled=edit
 $('mode').disabled=edit||!render3D
 draw()
}
function choose(n){
 tool=n;editMode(true)
 for(let el of document.querySelectorAll('[data-tool]'))el.classList.toggle('on',+el.dataset.tool===n)
 $('note').textContent=n<0?'拖动设备到空位，点击查看属性。':'点击格子放置或替换 · '+types[n]
}
for(let el of document.querySelectorAll('[data-tool]'))el.onclick=()=>choose(+el.dataset.tool)
$('edit').onclick=()=>choose(-1)
$('preview').onclick=()=>editMode(false)
$('floor').onpointerdown=e=>{
 if(e.target.dataset.i===undefined)return
 startCell=+e.target.dataset.i
 $('floor').setPointerCapture(e.pointerId)
}
$('floor').onpointerup=e=>{
 const j=document.elementFromPoint(e.clientX,e.clientY)?.dataset.i,i=startCell
 startCell=-1
 if(j===undefined||i<0)return
 const next=layout.slice();focusCell=+j
 if(tool>=0)next[j]=tool
 else if(i!==+j&&layout[i]){
  if(layout[j]){$('note').textContent='目标位置已占用，请拖到空位。';refresh();return}
  next[j]=layout[i];next[i]=0
  $('note').textContent='设备已移动，可切换至三维预览。'
 }
 commit(next)
}
$('floor').onpointercancel=()=>startCell=-1
$('undo').onclick=()=>{if(undoStack.length){layout=undoStack.pop();version++;refresh();setup()}}
$('clear').onclick=()=>{choose(-1);commit(Array(40).fill(0))}
$('accessible').onclick=()=>{choose(-1);commit(/*ACCESS*/)}
$('sample').onclick=()=>{choose(-1);commit(sample())}
$('save').onclick=()=>{
 const a=document.createElement('a')
 a.download='LoopFork-layout.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'LoopFork-04',layout})],{type:'application/json'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('load').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
  if(file.size>10000)throw Error()
  const obj=JSON.parse(await file.text())
  if(!['LoopFork-03','LoopFork-04'].includes(obj.format)||!Array.isArray(obj.layout)||obj.layout.length!==40||
    !obj.layout.every(v=>Number.isInteger(v)&&v>=0&&v<types.length))throw Error()
  choose(-1);commit(obj.layout);$('note').textContent='布局已导入。'
 }catch{alert('请选择有效的 LoopFork v0.3 / v0.4 布局 JSON 文件。')}
 e.target.value=''
}
refresh()
