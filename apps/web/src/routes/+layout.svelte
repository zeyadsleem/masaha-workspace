<script>
import {QueryClient,QueryClientProvider} from '@tanstack/svelte-query';
import {Toaster} from 'svelte-sonner';
import {ModeWatcher} from 'mode-watcher';
import {onNavigate} from '$app/navigation';
let {children}=$props();
const queryClient=new QueryClient({defaultOptions:{queries:{staleTime:15000,retry:1}}});
/* Real route changes use the same View Transition as in-app view switches. */
onNavigate((nav)=>{
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 return new Promise((resolve)=>{
  document.startViewTransition(async()=>{resolve();await nav.complete;});
 });
});
</script>
<ModeWatcher/><QueryClientProvider client={queryClient}>{@render children()}<Toaster richColors position="bottom-center" dir="rtl"/></QueryClientProvider>

<style>
:global(::view-transition-group(page)){animation:none}
:global(::view-transition-old(page)),:global(::view-transition-new(page)){object-fit:none;object-position:top;mix-blend-mode:normal}
:global(::view-transition-old(page)){animation:vt-out 180ms cubic-bezier(.55,0,1,.45) both}
:global(::view-transition-new(page)){animation:vt-in 280ms cubic-bezier(.22,1,.36,1) both}
:global(::view-transition-old(root)),:global(::view-transition-new(root)),
:global(::view-transition-old(app-header)),:global(::view-transition-new(app-header)),
:global(::view-transition-old(app-nav)),:global(::view-transition-new(app-nav)){animation:none;mix-blend-mode:normal}
@keyframes -global-vt-in{from{opacity:0;transform:translateX(var(--vt-enter,-28px)) translateY(6px) scale(.994)}to{opacity:1;transform:none}}
@keyframes -global-vt-out{from{opacity:1;transform:none}to{opacity:0;transform:translateX(var(--vt-exit,16px)) scale(.996)}}
@media(prefers-reduced-motion:reduce){
 :global(::view-transition-group(*)),:global(::view-transition-old(*)),:global(::view-transition-new(*)){animation:none!important}
}
</style>
