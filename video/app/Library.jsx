import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Plus, Minus, X, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { matchesTags, recentTags, visibleTags } from '../../src/library/positions.ts';
import { colorTags as sides, tagLabel, toggleTag } from '../../src/library/tags.ts';
import { positions } from './positions.js';
import { Sheet } from './Sheet.jsx';
import { Board } from './Diagram.jsx';
import { SourcePreview, SourceIcon } from './Sources.jsx';
import { Setup, initialSetup } from './Setup.jsx';
import { samplePhoto } from './photo.js';

const startingTags=[['Opening','Club night'],['Opening','To revisit'],['Opening','Tournament'],['Endgame','Study']];
const examples=positions.map((p,id)=>({
  ...p,id,tags:[p.side==='w'?'White':'Black',...startingTags[id]],tagsUpdatedAt:positions.length-id
}));
const actions={camera:'Take photo',library:'Photo library',setup:'Set up position'};
const titles={...actions,add:'New position',edit:'Edit position',create:'New position',remove:'Delete position?'};
export const sheetLinks={'#new-position':'add','#edit-position':'edit','#setup':'setup','#place-pieces':'setup','#processing':'processing','#review':'review','#castling':'review'};
const setupFromLink=()=>initialSetup(location.hash==='#place-pieces');
const photoFromLink=()=>samplePhoto(0,location.hash==='#castling');

function titleOf(item) { return item.name.trim() || 'Untitled position' }

// All study panes share one temporary collection. The player's tag and the
// side to move are separate, just as in an over-the-board position.
export function useLibrary(t){
  const [items,setItems]=useState(examples);
  const [selectedTags,setSelectedTags]=useState([]);
  const [expanded,setExpanded]=useState(false);
  const [selected,setSelected]=useState(()=>location.hash==='#edit-position'?examples[0]:null);
  const [pane,show]=useState(()=>sheetLinks[location.hash]??null);
  const [draft,setDraft]=useState('');
  const [error,warn]=useState('');
  const [setup,setSetup]=useState(setupFromLink);
  const modify=values=>setSetup(old=>({...old,...values}));
  const [photo,setPhoto]=useState(photoFromLink);
  const changePhoto=values=>setPhoto(old=>({...old,...values}));
  function startPhoto(index){
    setPhoto(samplePhoto(index));
    show('processing');
  }
  useEffect(()=>{
    if(pane!=='processing')return;
    const timer=setTimeout(()=>{
      if(location.hash==='#processing') history.replaceState(null,'','#review');
      show('review');
    },3600);
    return ()=>clearTimeout(timer);
  },[pane]);
  const nextId=useRef(examples.length);
  const opener=useRef(null);
  const used=useMemo(()=>recentTags(items),[items]);
  const custom=used.filter(tag=>!sides.includes(tag));
  const options=[...sides,...custom];
  const canExpand=custom.length>5;
  const shownTags=[...sides.filter(tag=>used.includes(tag)),...visibleTags(custom,selectedTags,expanded)];
  const clearFilters=()=>setSelectedTags([]);
  useEffect(()=>{
    setSelectedTags(tags=>tags.length?tags.filter(tag=>used.includes(tag)):tags);
    if(!canExpand) setExpanded(false);
  },[used,canExpand]);
  function update(item){
    setItems(rows=>rows.map(row=>row.id===item.id?item:row));
  }
  function change(values){
    const changed={...selected,...values};
    if(values.tags) changed.tagsUpdatedAt=Date.now();
    setSelected(changed);
    if(pane==='edit') update({...changed,name:titleOf(changed)});
  }
  function close(){
    show(null); setSelected(null); setDraft(''); warn('');
    if(sheetLinks[location.hash]) history.replaceState(null,'','#positions');
  }
  function open(item){
    opener.current=document.activeElement;
    setSelected(item || null);
    show(item?'edit':'add');
    setDraft(''); warn('');
    if(!item) setSetup(setupFromLink());
  }
  useEffect(()=>{
    if(!pane && opener.current){
      if(opener.current.isConnected && document.activeElement===document.body) opener.current.focus({preventScroll:true});
      opener.current=null;
    }
  },[pane]);
  useEffect(()=>{
    const navigate=()=>{
      const target=sheetLinks[location.hash];
      if(target==='edit' && items.length) open(items[0]);
      else if(target==='processing'||target==='review'){open();setPhoto(photoFromLink());show(target)}
      else if(target==='setup'||target==='add'){open();show(target)}
      else close();
    };
    window.addEventListener('hashchange',navigate);
    return ()=>window.removeEventListener('hashchange',navigate);
  },[items]);
  function review(position){
    const tags=[position.side==='w'?'White':'Black'];
    setSelected({...position,id:nextId.current,tags});
    show('create');
  }
  function commit(){
    const tags=draft.trim()?addTags(draft):selected.tags;
    if(!tags) return;
    nextId.current++;
    const item={...selected,name:titleOf(selected),tags,tagsUpdatedAt:Date.now()};
    setItems(rows=>[item,...rows]);
    clearFilters(); close();
  }
  function remove(){
    setItems(rows=>rows.filter(p=>p.id!==selected.id));
    clearFilters(); close();
  }
  function addTags(value){
    let tags=selected.tags;
    for(const word of value.split(',').map(s=>s.trim()).filter(Boolean)){
      const tag=sides.find(side=>t(side).toLowerCase()===word.toLowerCase())
        ?? [...options,...tags].find(tag=>tag.toLowerCase()===word.toLowerCase()) ?? word;
      if(tags.includes(tag)) continue;
      tags=toggleTag(tags,tag);
    }
    if(tags.filter(t=>!sides.includes(t)).length>8 || tags.some(t=>[...t].length>32)){
      warn('Use up to eight tags, with 32 characters each.');
      return;
    }
    if(tags!==selected.tags) change({tags});
    warn('');
    return tags;
  }
  function addDraft(){
    if(addTags(draft)) setDraft('');
  }
  function discard(tag){
    change({tags:selected.tags.filter(t=>t!==tag)}); warn('');
  }
  const visible=items.filter(p=>matchesTags(p,selectedTags));
  return {t,items,visible,update,options,shownTags,selectedTags,setSelectedTags,clearFilters,canExpand,expanded,setExpanded,
    pane,show,selected,change,setup,modify,opener,photo,changePhoto,startPhoto,
    open,close,review,commit,remove,addTags,discard,draft,addDraft,error,
    type:value=>{setDraft(value);warn('')}};
}

function PositionTile({item,medium,color,choose,edit}){
  const press=useRef(null);
  const skip=useRef(false);
  function cancel(){
    clearTimeout(press.current?.timer);
    press.current=null;
  }
  useEffect(()=>cancel,[]);
  function inspect(){
    cancel();
    if(skip.current) return;
    skip.current=true;
    edit(item);
  }
  function down(e){
    cancel();
    skip.current=false;
    if(!e.isPrimary || e.button!==0) return;
    press.current={x:e.clientX,y:e.clientY,timer:setTimeout(inspect,500)};
  }
  function move(e){
    const start=press.current;
    if(start && Math.hypot(e.clientX-start.x,e.clientY-start.y)>10){
      cancel(); skip.current=true;
    }
  }
  return <button className="position-tile" aria-label={item.name} title="Hold or right-click to edit" aria-keyshortcuts="Shift+F10"
    onPointerDown={down} onPointerMove={move} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
    onContextMenu={e=>{e.preventDefault();skip.current=false;inspect()}}
    onKeyDown={e=>{
      if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){
        e.preventDefault();skip.current=false;inspect();
      }
    }}
    onClick={e=>{if(!skip.current||!e.detail) choose(item)}}>
    <Board {...{medium,color}} sample={item} mini/>
    <span className="tile-name">{item.name}</span>
  </button>;
}

function Editor({lib,medium,color}){
  const {selected:item,pane,change,options,draft,type,error,t}=lib;
  const tagName=tag=>tagLabel(tag,t);
  const remaining=options.filter(tag=>!item.tags.includes(tag));
  const creating=pane==='create';
  return <>
    <div className="position-summary">
      <Board sample={item} medium={medium} color={color} mini/>
      {pane==='remove'?<strong>{item.name}</strong>:
        <label className="edit-name">
          <input value={item.name} aria-label="Position title" placeholder="Untitled position" maxLength={60}
            onChange={e=>change({name:e.target.value})} onFocus={e=>e.target.select()}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}/>
          <Pencil aria-hidden="true"/>
        </label>}
    </div>
    {pane==='remove'?<>
      <p className="warning">This removes the position, its conversation and saved lines from this preview.</p>
      <div className="confirm-row">
        <button onClick={()=>lib.show('edit')}>{t('Cancel')}</button>
        <button className="delete" onClick={lib.remove}><Trash2/>{t('Delete position')}</button>
      </div>
    </>:<>
      <h4>{t('Tags')}</h4>
      {!!item.tags.length && <div className="tag-row" role="group" aria-label={t('Selected tags')}>
        {item.tags.map(tag=><button key={tag} className="attached" aria-label={t('Remove tag {tag}',{tag:tagName(tag)})} onClick={()=>lib.discard(tag)}>{tagName(tag)}<X/></button>)}
      </div>}
      <form className="new-tag" onSubmit={e=>{e.preventDefault();lib.addDraft()}}>
        <input aria-label={t('New tag')} placeholder={t('New tag')} enterKeyHint="done" autoCapitalize="none" maxLength={271}
          value={draft} onChange={e=>type(e.target.value)}
          onKeyDown={e=>{if(e.key===','&&!e.nativeEvent.isComposing){e.preventDefault();lib.addDraft()}}}/>
        <button type="submit" className="icon" aria-label={t('Add tag')} disabled={!draft.trim()}><Plus/></button>
      </form>
      {error && <div className="tag-error" role="alert">{error}</div>}
      {!!remaining.length && <>
        <h4>{t('Suggested tags')}</h4>
        <div className="tag-row suggested" role="group" aria-label={t('Suggested tags')}>
          {remaining.map(tag=><button key={tag} aria-label={t('Add tag {tag}',{tag:tagName(tag)})} onClick={()=>lib.addTags(tag)}>{tagName(tag)}<Plus/></button>)}
        </div>
      </>}
      {creating?<button className="cta" onClick={lib.commit}>{t('Save position')}</button>:
        <button className="delete" onClick={()=>lib.show('remove')}><Trash2/>{t('Delete position')}</button>}
    </>}
  </>;
}

function PositionSheet({lib,medium,color,Line}){
  const {pane,show,close,opener,t}=lib;
  const back=actions[pane]?()=>show('add'):pane==='remove'?()=>show('edit'):null;
  return <Sheet {...{pane,close,back,opener}} title={t(titles[pane])} closeLabel={t('Close')}>
    {pane==='add'?<div className="sources">
      {Object.entries(actions).map(([key,label])=>
        <button key={key} onClick={()=>show(key)}><SourceIcon type={key}/>{t(label)}<ChevronRight/></button>)}
    </div>:pane==='setup'?<Setup {...{lib,medium,color,Line}}/>
      :actions[pane]?<SourcePreview {...{lib,medium,color}}/>:<Editor {...{lib,medium,color}}/>}
  </Sheet>;
}

export function Library({lib,medium,color,choose,Line}){
  const {shownTags,selectedTags,setSelectedTags,clearFilters,canExpand,expanded,setExpanded,visible,pane,t}=lib;
  const filtersId=useId();
  const expandLabel=t(expanded?'Show fewer tags':'Show all tags');
  const filtering=selectedTags.length>0;
  const strip=useRef(null);
  const previous=useRef([]);
  useLayoutEffect(()=>{
    const active=selectedTags.find(tag=>!previous.current.includes(tag))??selectedTags.at(-1);
    previous.current=selectedTags;
    const row=strip.current;
    if(!row || expanded) return;
    const chip=row.children[shownTags.indexOf(active)];
    if(!chip) row.scrollLeft=0;
    else chip.scrollIntoView({block:'nearest',inline:'nearest',container:'nearest'});
  },[expanded,selectedTags]);
  return <>
    {!!shownTags.length && <nav className="filters" aria-label={t('Position filters')} inert={!!pane}>
      {canExpand && <button className="icon" aria-label={expandLabel} title={expandLabel}
        aria-expanded={expanded} aria-controls={filtersId} onClick={()=>setExpanded(value=>!value)}>
        {expanded?<Minus/>:<Plus/>}
      </button>}
      <div ref={strip} id={filtersId} className={expanded?'tag-filters expanded':'tag-filters'} role="group" aria-label={t('Filter by tags')}>
        {shownTags.map(tag=><button key={tag} aria-pressed={selectedTags.includes(tag)}
          onClick={()=>setSelectedTags(tags=>toggleTag(tags,tag))}>{tagLabel(tag,t)}</button>)}
      </div>
      {filtering && <button className="icon" onClick={clearFilters} aria-label={t('Clear tag filters')} title={t('Clear tag filters')}><X/></button>}
    </nav>}
    <div className="collection" inert={!!pane}>
      <div className="shelf">{visible.map(p=>
        <PositionTile key={p.id} item={p} {...{color,medium,choose}} edit={lib.open}/>
      )}</div>
      {!visible.length && <div className="empty">
        {t(filtering?'No matching positions':'No positions yet')}
        {filtering && <button onClick={clearFilters}>{t('Clear filters')}</button>}
      </div>}
    </div>
    <div className="foot" inert={!!pane}>
      <button className="add-position" title={t('New position')} aria-label={t('New position')} aria-haspopup="dialog" onClick={()=>lib.open()}><Plus/></button>
    </div>
    {pane && <PositionSheet {...{lib,medium,color,Line}}/>}
  </>;
}
