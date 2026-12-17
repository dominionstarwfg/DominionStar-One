/* DominionStar Executive OS — authenticated, approved-member social actions.
 * Review branch only. Existing RPCs/table policies remain the security authority.
 */
(() => {
  'use strict';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[char]));
  // Linkify only HTTP(S); keep all user-entered text escaped.
  const linkify = value => String(value ?? '').split(/(https?:\/\/[^\s<>"']+)/gi).map(part => {
    if (!/^https?:\/\//i.test(part)) return escapeHtml(part);
    const trailing=(part.match(/[).,!?;:]+$/)||[])[0]||'';
    const candidate=part.slice(0,part.length-trailing.length);
    try {
      const url=new URL(candidate);
      if (!['http:','https:'].includes(url.protocol)) return escapeHtml(part);
      return '<a href="'+escapeHtml(url.href)+'" target="_blank" rel="noopener noreferrer nofollow">'+escapeHtml(candidate)+'</a>'+escapeHtml(trailing);
    } catch { return escapeHtml(part); }
  }).join('');

  const postKind = post => {
    const body=String(post.body||post.description||'');
    if (/https?:\/\/(?:[\w-]+\.)*zoom\.us\/(?:j\/|my\/|wc\/join\/|s\/)/i.test(body)) return 'meeting';
    if (/https?:\/\/[^\s<>"']+/i.test(body)) return 'link';
    if (/^(quote|inspiration)$/i.test(String(post.post_type||''))) return 'quote';
    if (/^announcement$/i.test(String(post.post_type||''))) return 'announcement';
    return 'text';
  };
  const icons = {
    love:'<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z"/>',
    comment:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 1 1 16.1-3.8Z"/>',
    repost:'<path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3"/>',
    share:'<path d="M12 16V3m0 0L7 8m5-5 5 5"/><path d="M4 13v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  };
  const icon = name => '<svg class="ds30-action-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  const displayDate = value => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.valueOf()) ? '' : parsed.toLocaleDateString();
  };
  const asPosts = result => Array.isArray(result) ? result : [];
  const readableCount = (count, known) => known ? String(count) : '—';

  async function mount({client, memberId, target, resultLimit=20}) {
    if (!client || !memberId || !target) throw new Error('The member feed requires a verified session.');
    if (target.__ds30Controller) {
      await target.__ds30Controller.refresh();
      return;
    }
    let posts = [];
    let avatarUrls = new Map();
    let busy = false;
    let revision = 0;
    const status = document.createElement('p');
    status.className = 'ds30-social-status';
    status.setAttribute('role','status');
    status.setAttribute('aria-live','polite');
    target.insertAdjacentElement('afterend',status);
    const notice = (message, isError = false) => {
      status.textContent = message;
      status.classList.toggle('ds30-social-error',Boolean(isError));
    };
    const linkFor = id => new URL('/community/?post='+encodeURIComponent(id),location.origin).href;
    const findPost = id => posts.find(post => String(post.id) === String(id));
    const copy = async value => {
      if (!navigator.clipboard?.writeText) throw new Error('Copy requires a secure browser connection.');
      await navigator.clipboard.writeText(value);
    };
    // Text-only export of a post already visible to this authenticated member.
    // Media is not included; media downloads require a verified storage workflow.
    const downloadPostText = post => {
      const body=[post.title,post.body||post.description,'Original post: '+linkFor(post.id)]
        .filter(Boolean).join('\n\n');
      const plain=new Blob([body+'\n'],{type:'text/plain;charset=utf-8'});
      const objectUrl=URL.createObjectURL(plain);
      const link=document.createElement('a');
      const slug=String(post.title||'community-post').normalize('NFKD')
        .replace(/[^a-z0-9-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,70)||'community-post';
      link.href=objectUrl;
      link.download='DominionStar-'+slug+'.txt';
      document.body.appendChild(link);
      try{link.click();}
      finally{link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);}
    };
    const render = (counts) => {
      target.innerHTML = posts.map(post => {
        const author=post.author_preferred_name||post.author_full_name||'DominionStar Member';
        const authorRank=String(post.author_rank||'').trim() || '—';
        const foundingNumber=Number(post.author_exclusive_number);
        const founding=Number.isInteger(foundingNumber)&&foundingNumber>=1&&foundingNumber<=20
          ? 'Founding Member #'+foundingNumber : '';
        const avatarUrl=post.author_avatar_path?avatarUrls.get(post.author_avatar_path):null;
        const description=String(post.body||post.description||'');
        // Preserve the actual saved post; let the layout determine its height.
        const kind=postKind(post);
        const length=description.length>320?'long':'short';
        const messageContent=kind==='meeting'||kind==='link'
          ? '<div class="ds30-post-message-bubble">'+
              (kind==='meeting'?'<div class="ds30-post-message-label">Shared Zoom meeting link</div>':'')+
              '<p class="ds30-post-copy">'+linkify(description)+'</p></div>'
          : '<p class="ds30-post-copy">'+linkify(description)+'</p>';
        const stats=counts.get(String(post.id))||{};
        const loveCount=readableCount(stats.loves||0,stats.reactionsKnown);
        const commentCount=readableCount(stats.comments||0,stats.commentsKnown);
        const initials=author.trim().split(/\s+/).map(word=>word[0]).slice(0,2).join('').toUpperCase();
        const isLoved=Boolean(stats.viewerLoved);
        return `
        <article class="ds30-social-post" data-post-kind="${kind}" data-post-length="${length}" data-post-id="${escapeHtml(post.id)}">
          <header class="ds30-post-authorbar">
            <span class="ds30-author-avatar" aria-hidden="true">
              <span class="ds30-author-initials">${escapeHtml(initials||'DS')}</span>
              ${avatarUrl?'<img class="ds30-author-photo" src="'+escapeHtml(avatarUrl)+'" alt="" loading="lazy">':''}
            </span>
            <div class="ds30-post-author">
              <strong>${escapeHtml(author)}</strong>
              <div class="ds30-author-credentials">
                <span class="ds30-post-rank">Contract Level: ${escapeHtml(authorRank)}</span>
                ${founding?'<span class="ds30-post-founding">'+escapeHtml(founding)+'</span>':''}
              </div>
              <small>${escapeHtml(displayDate(post.created_at))} <span aria-hidden="true">·</span> ${escapeHtml(post.post_type||'Update')}</small>
            </div>
            <div class="ds30-post-options">
              <button class="ds30-more-button" type="button" data-social="menu" aria-label="More post options" aria-expanded="false">${icon('more')}</button>
              <div class="ds30-post-menu" hidden>
                <button type="button" data-social="copy">Copy post text</button>
                <button type="button" data-social="link">Copy post link</button>
                <button type="button" data-social="download">Download post text (.txt)</button>
              </div>
            </div>
          </header>
          ${post.title ? '<h3>'+escapeHtml(post.title)+'</h3>' : ''}
          ${messageContent}
          <div class="ds30-post-engagement" aria-label="Post engagement">
            <span>${loveCount} ${stats.loves===1?'love':'loves'}</span>
            <span>${commentCount} ${stats.comments===1?'comment':'comments'}</span>
          </div>
          <div class="ds30-post-actions" role="group" aria-label="Post actions">
            <button type="button" class="${isLoved?'is-loved':''}" data-social="love" aria-label="Love this post" aria-pressed="${isLoved}">${icon('like')}<span>Like</span></button>
            <button type="button" data-social="comment" aria-expanded="false">${icon('comment')}<span>Comment</span></button>
            <button type="button" data-social="repost" title="Share the original post to your professional network">${icon('repost')}<span>Repost</span></button>
            <button type="button" data-social="share">${icon('share')}<span>Share</span></button>
          </div>
          <form class="ds30-comment-form" hidden>
            <label for="ds30-comment-${escapeHtml(post.id)}">Your comment</label>
            <div class="ds30-comment-row">
              <textarea id="ds30-comment-${escapeHtml(post.id)}" maxlength="1500" rows="2" required placeholder="Write a thoughtful comment…"></textarea>
              <button type="submit">Post</button>
            </div>
          </form>
        </article>`;
      }).join('') || '<div class="dashboard-empty-compact"><strong>No community posts yet.</strong><p>Be the first to share an update.</p><a href="/community/">Open Community →</a></div>';
      // Broken/expired profile image URLs must fall back to the author's initials.
      target.querySelectorAll?.('.ds30-author-photo').forEach(image => {
        image.addEventListener('error',() => image.remove(),{once:true});
      });
    };
    const refresh = async () => {
      const current=++revision;
      const safeLimit=Math.max(1,Math.min(20,Number(resultLimit)||20));
      const result=await client.rpc('list_community_feed',{result_limit:safeLimit});
      if(current!==revision)return;
      if(result.error)throw result.error;
      posts=asPosts(result.data).filter(p=>p && p.id);
      if(!posts.length){avatarUrls=new Map();render(new Map());return;}
      const ids=posts.map(post=>post.id);
      const avatarPaths=[...new Set(posts.map(post=>post.author_avatar_path).filter(path=>typeof path==='string'&&path.trim()))];
      const avatarLookup=Promise.all(avatarPaths.map(async path=>{
        try {
          const signed=await client.storage.from('member-avatars').createSignedUrl(path,3600);
          return [path,signed.error?null:(signed.data?.signedUrl||null)];
        } catch {return [path,null];}
      }));
      const [reactionResult,commentResult,avatarEntries]=await Promise.all([
        client.from('community_reactions').select('message_id,user_id,reaction').in('message_id',ids),
        client.from('community_comments').select('message_id').in('message_id',ids).eq('is_deleted',false),
        avatarLookup
      ]);
      if(current!==revision)return;
      avatarUrls=new Map(avatarEntries.filter(item=>item[1]));
      const reactionOk=!reactionResult.error,commentOk=!commentResult.error;
      const counts=new Map(ids.map(id=>[String(id),{
        loves:0,comments:0,viewerLoved:false,reactionsKnown:reactionOk,commentsKnown:commentOk
      }]));
      if(reactionOk)(reactionResult.data||[]).forEach(reaction=>{
        const info=counts.get(String(reaction.message_id));
        if(!info||reaction.reaction!=='love')return;
        info.loves+=1;
        if(reaction.user_id===memberId)info.viewerLoved=true;
      });
      if(commentOk)(commentResult.data||[]).forEach(comment=>{
        const info=counts.get(String(comment.message_id));
        if(info)info.comments+=1;
      });
      render(counts);
      if(!reactionOk||!commentOk)notice('Some reaction totals are unavailable. You can still open the full conversation.');
    };
    const inFlight = async work => {
      if(busy)return;
      busy=true;
      target.setAttribute('aria-busy','true');
      try { await work(); }
      catch(error){ notice(error?.message||'The action could not be completed.',true); }
      finally{busy=false;target.removeAttribute('aria-busy');}
    };
    const refreshAfterSaved = async message => {
      try{await refresh();notice(message);}
      catch{notice(message+' Refresh the page to see the latest updates.');}
    };
    const closeMenus = () => {
      target.querySelectorAll('.ds30-post-menu').forEach(menu=>menu.hidden=true);
      target.querySelectorAll('[data-social="menu"]').forEach(button=>button.setAttribute('aria-expanded','false'));
    };
    target.addEventListener('click', event => {
      const button=event.target.closest('button[data-social]');
      if(!button||!target.contains(button))return;
      if(busy)return;
      const card=button.closest('.ds30-social-post');
      const post=findPost(card?.dataset.postId);
      if(!post)return;
      const action=button.dataset.social;
      if(action==='menu'){
        const menu=card.querySelector('.ds30-post-menu'),willOpen=menu.hidden;
        closeMenus();menu.hidden=!willOpen;
        button.setAttribute('aria-expanded',String(willOpen));return;
      }
      closeMenus();
      if(action==='comment'){
        const form=card.querySelector('.ds30-comment-form');
        if(post.is_locked){notice('Comments are closed for this post.',true);return;}
        form.hidden=!form.hidden;
        button.setAttribute('aria-expanded',String(!form.hidden));
        if(!form.hidden)form.querySelector('textarea')?.focus();
        return;
      }
      if(action==='love')return void inFlight(async()=>{
        notice('Saving your reaction…');
        const result=await client.rpc('community_toggle_reaction',{
          target_message_id:post.id,target_reaction:'love'
        });
        if(result.error)throw result.error;
        await refreshAfterSaved('Reaction updated.');
      });
      if(action==='copy')return void inFlight(async()=>{
        await copy([post.title,post.body||post.description].filter(Boolean).join('\n\n'));
        notice('Post text copied.');
      });
      if(action==='link')return void inFlight(async()=>{
        await copy(linkFor(post.id));notice('Post link copied.');
      });
      if(action==='download'){
        try{downloadPostText(post);notice('Post text saved to your device.');}
        catch(error){notice(error?.message||'Download failed.',true);}
        return;
      }
      if(action==='share'){
        const url=linkFor(post.id);
        return void inFlight(async()=>{
          if(navigator.share)await navigator.share({title:post.title||'DominionStar post',url});
          else await copy(url);
          notice(navigator.share?'Share sheet opened.':'Post link copied.');
        });
      }
      if(action==='repost'){
        if(!window.confirm('Repost this professional update to the DominionStar community?'))return;
        return void inFlight(async()=>{
          const original=String(post.body||post.description||'').slice(0,1250);
          const author=post.author_preferred_name||post.author_full_name||'a DominionStar member';
          const message=('↻ Reposted from '+author+'\n\n'+original+'\n\nOriginal: '+linkFor(post.id)).slice(0,2000);
          const result=await client.from('community_messages').insert({
            user_id:memberId,
            title:('Reposted: '+String(post.title||'Community update')).slice(0,120),
            body:message,post_type:'discussion',is_pinned:false
          });
          if(result.error)throw result.error;
          await refreshAfterSaved('Reposted to the community.');
        });
      }
    });
    target.addEventListener('submit',event=>{
      const form=event.target.closest('.ds30-comment-form');
      if(!form)return;
      event.preventDefault();
      if(busy)return;
      const card=form.closest('.ds30-social-post');
      const post=findPost(card?.dataset.postId);
      const body=form.querySelector('textarea')?.value.trim();
      if(!post||!body)return;
      if(post.is_locked){notice('Comments are closed for this post.',true);return;}
      inFlight(async()=>{
        const result=await client.from('community_comments').insert({
          message_id:post.id,user_id:memberId,body:body.slice(0,1500)
        });
        if(result.error)throw result.error;
        // Noncritical mention alerts are handled separately by the Community workflow.
        const input=form.querySelector('textarea');
        if(input)input.value='';
        await refreshAfterSaved('Comment posted.');
      });
    });
    target.__ds30Controller={refresh};
    await refresh();
  }
  window.DSDashboardSocial={mount};
})();
