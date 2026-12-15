'use client';

import { useState } from 'react';
import type { EnrollmentFormConfig,EnrollmentField } from '@/lib/enrollment-form-default';
import { ActionForm } from '@/components/action-form';
import { saveEnrollmentFormConfig } from '@/app/actions';

const fieldTypes:EnrollmentField['type'][]=['text','email','tel','date','number','textarea','select','checkbox'];
export function EnrollmentFormEditor({initial}:{initial:EnrollmentFormConfig}){
 const [config,setConfig]=useState(initial);
 const updateSection=(index:number,key:string,value:string)=>setConfig(current=>({...current,sections:current.sections.map((section,i)=>i===index?{...section,[key]:value}:section)}));
 const updateField=(si:number,fi:number,key:string,value:unknown)=>setConfig(current=>({...current,sections:current.sections.map((section,i)=>i!==si?section:{...section,fields:section.fields.map((field,j)=>j===fi?{...field,[key]:value}:field)})}));
 const addSection=()=>setConfig(current=>({...current,sections:[...current.sections,{id:`section_${Date.now()}`,title:'New section',description:'',fields:[]}]}));
 const addField=(si:number)=>setConfig(current=>({...current,sections:current.sections.map((section,i)=>i===si?{...section,fields:[...section.fields,{id:`custom_${Date.now()}`,label:'New question',type:'text',required:false,options:[],placeholder:'',full:false}]}:section)}));
 const removeSection=(si:number)=>setConfig(current=>({...current,sections:current.sections.filter((_,i)=>i!==si)}));
 const removeField=(si:number,fi:number)=>setConfig(current=>({...current,sections:current.sections.map((section,i)=>i===si?{...section,fields:section.fields.filter((_,j)=>j!==fi)}:section)}));
 return <div className="form-config-editor">
  <p className="muted">Manage the public enrollment form here. Use a unique field ID for existing answers you want to keep connected to student records; new question IDs can use names such as `custom_project_goal`.</p>
  {config.sections.map((section,si)=><article className="form-config-section" key={section.id}>
   <div className="split-form"><label>Section title<input value={section.title} onChange={e=>updateSection(si,'title',e.target.value)} maxLength={100}/></label><label>Section ID<input value={section.id} onChange={e=>updateSection(si,'id',e.target.value)} maxLength={60}/></label><label className="wide">Description<input value={section.description} onChange={e=>updateSection(si,'description',e.target.value)} maxLength={240}/></label></div>
   {section.fields.map((field,fi)=><div className="form-config-field" key={`${section.id}-${fi}`}>
    <div className="split-form"><label>Question<input value={field.label} onChange={e=>updateField(si,fi,'label',e.target.value)} maxLength={160}/></label><label>Answer ID<input value={field.id} onChange={e=>updateField(si,fi,'id',e.target.value)} maxLength={60}/></label><label>Input type<select value={field.type} onChange={e=>updateField(si,fi,'type',e.target.value)}>{fieldTypes.map(type=><option key={type}>{type}</option>)}</select></label><label>Placeholder<input value={field.placeholder} onChange={e=>updateField(si,fi,'placeholder',e.target.value)} maxLength={120}/></label>
     {field.type==='select'&&<label className="wide">Dropdown options, separated by commas<textarea value={field.options.join(', ')} onChange={e=>updateField(si,fi,'options',e.target.value.split(',').map(value=>value.trim()).filter(Boolean))} rows={2}/></label>}
     <label className="check-row"><input type="checkbox" checked={field.required} onChange={e=>updateField(si,fi,'required',e.target.checked)}/>Required</label><button className="button secondary" type="button" onClick={()=>removeField(si,fi)}>Remove question</button>
    </div>
   </div>)}
   <div className="form-config-actions"><button className="button secondary" type="button" onClick={()=>addField(si)}>＋ Add question</button><button className="button secondary" type="button" onClick={()=>removeSection(si)}>Remove section</button></div>
  </article>)}
  <div className="form-config-actions"><button className="button secondary" type="button" onClick={addSection}>＋ Add section</button><ActionForm action={saveEnrollmentFormConfig} submitLabel="Publish enrollment form"><input type="hidden" name="config" value={JSON.stringify(config)}/></ActionForm></div>
 </div>
}
