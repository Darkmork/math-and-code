import { Component } from '@angular/core';
import { trigger, state, style, transition, animate } from '@angular/animations';
import {RouterLink} from '@angular/router';

@Component({
  selector: 'app-hero',
  templateUrl: './hero.component.html',
  styleUrls: ['./hero.component.css'],
  imports: [
    RouterLink
  ],
  animations: [
    trigger('fadeIn', [
      state('void', style({opacity: 0})), // Estado inicial
      transition(':enter', [ // Cuando el componente se carga
        animate('1s ease-in', style({opacity: 1}))
      ])
    ])
  ]
})
export class HeroComponent {}
