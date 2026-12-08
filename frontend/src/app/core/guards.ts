import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const a = inject(AuthService);
  return a.loggedIn() ? true : inject(Router).createUrlTree(['/login']);
};

export const adminGuard: CanActivateFn = () => {
  const a = inject(AuthService);
  if (!a.loggedIn()) return inject(Router).createUrlTree(['/login']);
  return a.isAdmin() ? true : inject(Router).createUrlTree(['/billing']);
};

export const guestGuard: CanActivateFn = () => {
  const a = inject(AuthService);
  return a.loggedIn() ? inject(Router).createUrlTree([a.isAdmin() ? '/dashboard' : '/billing']) : true;
};
