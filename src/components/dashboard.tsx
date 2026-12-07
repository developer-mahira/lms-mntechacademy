import type { ReactNode } from 'react';
import { logout } from '@/app/actions';
import { Brand } from '@/components/brand';
import { DashboardNavigation } from '@/components/dashboard-navigation';
export function Dashboard({name,role,active,children}:{name:string;role:string;active:string;children:ReactNode}){
 const student=role==='student';
 const items:[string,string,string][]=role==='admin'?[['home','Overview','/admin'],['batches','Batches','/admin#batches'],['students','Students','/admin#students'],['teachers','Teachers','/admin#teachers'],['add','Add teacher','/admin#teacher-accounts'],['admin','Administrators','/admin#administrators'],['fees','Fee review','/admin#fees'],['classes','Classes','/admin#classes'],['activity','Activity','/admin#activity'],['attendance','Attendance','/admin#attendance']]:role==='teacher'?[['home','Overview','/teacher'],['batches','My batches','/teacher#batches'],['classes','Classes','/teacher#classes'],['attendance','Attendance','/teacher#attendance']]:[['home','Overview','/student'],['classes','My classes','/student#classes'],['fees','Fee payments','/student#fees'],['attendance','Attendance','/student#attendance']];
 const profileItem:[string,string,string]|undefined=student?['profile','My profile','/student#profile']:undefined;
 return <div className="app-shell"><aside className={`sidebar${student?' has-footer-profile':''}`}><div className="side-brand"><Brand href={`/${role}`} surface="dark"/></div><span className="nav-label">Workspace</span><DashboardNavigation items={items} active={active} footerItem={profileItem}/><div className="side-user"><span className="avatar">{name.split(/\s+/).map(v=>v[0]).slice(0,2).join('').toUpperCase()}</span><div><strong>{name}</strong><small>{role}</small></div><form action={logout}><button className="logout">Log out</button></form></div></aside><main className="main-content" data-section="overview">{children}</main></div>
}
export function PageHeader({title,subtitle}:{title:string;subtitle:string}){return <header className="topline"><div><h1>{title}</h1><p>{subtitle}</p></div><span className="today">{new Intl.DateTimeFormat('en',{weekday:'short',month:'short',day:'numeric'}).format(new Date())}</span></header>}
export function Stat({label,value,icon}:{label:string;value:string|number;icon:string}){return <article className="stat-card"><span className="stat-icon">{icon}</span><small>{label}</small><strong>{value}</strong></article>}
export function Panel({title,children,meta}:{title:string;children:ReactNode;meta?:string}){return <section className="panel"><div className="panel-head"><h2>{title}</h2>{meta&&<small>{meta}</small>}</div>{children}</section>}
export function Empty({children='Nothing here yet.'}:{children?:ReactNode}){return <div className="empty">{children}</div>}
