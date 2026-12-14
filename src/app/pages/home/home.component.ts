import {Component} from '@angular/core';
import {Router} from '@angular/router';
import {NavigationService} from '../../../lib/services/navigation.service';
import {AuthenticationService} from '../../../lib/services/authentication.service';

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    standalone: false
})
export class HomeComponent {

  constructor(public navigator: NavigationService, public authenticationService: AuthenticationService,
              private router: Router) {
  }

  goTo(path: string) {
    if (this.authenticationService.isLoggedIn()) {
      this.router.navigate([path]);
    } else {
      this.authenticationService.setPostLoginRedirect(path);
      window.location.href = this.authenticationService.getLoginUrl(path);
    }
  }
}

