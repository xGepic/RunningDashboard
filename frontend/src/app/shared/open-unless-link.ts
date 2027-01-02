import { NavigationExtras, Router } from '@angular/router';

/** For a whole row or card that opens a page: goes there, unless the click was on a link or a control inside it, which does its own thing. */
export function openUnlessLink(event: MouseEvent, router: Router, commands: unknown[], extras?: NavigationExtras): void {
  if ((event.target as HTMLElement).closest('a, button, input, select')) return;
  router.navigate(commands, extras);
}
