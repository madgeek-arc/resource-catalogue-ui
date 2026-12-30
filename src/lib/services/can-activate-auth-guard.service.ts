import {Injectable} from '@angular/core';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import {merge, Observable, of} from 'rxjs';
import {filter, map, take} from 'rxjs/operators';
import {AuthenticationService} from './authentication.service';
import {NavigationService} from './navigation.service';

@Injectable()
export class CanActivateViaAuthGuard  {
    constructor(public authenticationService: AuthenticationService, public navigator: NavigationService) {
    }

    canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean> {
        if (this.authenticationService.getIsUserLoggedIn()) {
            return of(true);
        }
        // On a fresh page load (pasted link / refresh) the user info has not arrived yet:
        // wait for /user/info to resolve instead of rejecting the navigation outright.
        this.authenticationService.refreshUserInfo();
        return merge(
            this.authenticationService.currentUser$.pipe(filter(user => user !== null), map(() => true)),
            this.authenticationService.userInfoFailed$.pipe(map(() => false))
        ).pipe(take(1));
    }
}
