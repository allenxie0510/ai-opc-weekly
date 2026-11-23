import {createClient} from '@supabase/supabase-js';
import {weekStart} from '../../lib/reading/model';
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key)throw new Error('Brief generation requires server configuration');
const db=createClient(url,key);
async function main(){
 const week=weekStart(),end=new Date(),start=new Date(end.getTime()-7*86400000);
 const{data,error}=await db.from('radar_items').select('id,title,source_name,news_queue!inner(state,draft)').eq('status','published').eq('news_queue.state','published').gte('published_at',start.toISOString()).lt('published_at',end.toISOString()).order('published_at',{ascending:false}).limit(300);if(error)throw error;
 if(!data?.length){console.log('No published items this week; no filler brief created.');return;}
 const ranked=data.map(i=>{const q=Array.isArray(i.news_queue)?i.news_queue[0]:i.news_queue;const d=q?.draft as Record<string,unknown>|undefined;return {...i,lane:String(d?.lane||'other'),score:Number(d?.importance||0)+Number(d?.usefulness||0)+Number(d?.evidence||0)};}).filter(i=>i.score>=10).sort((a,b)=>b.score-a.score);
 const chosen:typeof ranked=[];
 const add=(i:typeof ranked[number])=>{if(chosen.length<6&&!chosen.some(p=>p.id===i.id)&&chosen.filter(p=>p.source_name===i.source_name).length<2)chosen.push(i);};
 for(const lane of ['industry','tools','business']){const item=ranked.find(i=>i.lane===lane);if(item)add(item);}
 ranked.forEach(add);
 if(!chosen.length){console.log('No quality-qualified candidates; skipping.');return;}
 const{error:writeError}=await db.from('news_briefs').upsert({slug:week,title:`本周值得关注的新变化 · ${week}`,summary:`本期汇集 ${chosen.length} 条通过质量把关的精选资讯，覆盖 ${new Set(chosen.map(i=>i.source_name)).size} 个来源。\n\n阅读提示：先从与你当前工作有关的主题开始，每条保留原文与推荐理由。本站仅整理已发布内容，不另行补写未经核对的事实。`,item_ids:chosen.map(i=>i.id),status:'published',published_at:new Date().toISOString()},{onConflict:'slug',ignoreDuplicates:true});if(writeError)throw writeError;console.log(`Weekly edition ${week}: ${chosen.length} published references; existing briefs preserved. Published from quality-checked references.`);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
