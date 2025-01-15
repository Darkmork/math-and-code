import { Component } from '@angular/core';
import {RouterLink} from '@angular/router';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  imports: [
    RouterLink
  ],
  styleUrls: ['./header.component.css']
})
export class HeaderComponent {
  isMenuOpen = false; // Controla si el menú está abierto o cerrado

  // Función para alternar el menú
  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
  }
}
