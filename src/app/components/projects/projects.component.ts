import { Component } from '@angular/core';
import { trigger, state, style, transition, animate } from '@angular/animations';
import {NgForOf} from '@angular/common';

@Component({
  selector: 'app-projects',
  templateUrl: './projects.component.html',
  styleUrls: ['./projects.component.css'],
  imports: [
    NgForOf
  ],
  animations: [
    trigger('slideIn', [
      state('void', style({transform: 'translateY(50px)', opacity: 0})), // Estado inicial
      transition(':enter', [ // Cuando el componente se carga
        animate('0.5s ease-out', style({transform: 'translateY(0)', opacity: 1}))
      ])
    ])
  ]
})
export class ProjectsComponent {
  projects = [
    {
      title: 'Sistema de Gestión de Inventarios',
      description: 'Una plataforma web para gestionar inventarios en tiempo real, con integración de códigos de barras y notificaciones automáticas.',
      image: 'https://images.unsplash.com/photo-1559325280-e31138f59e10?q=80&w=3131&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/inventarios'
    },
    {
      title: 'Aplicación de Reservas de Restaurantes',
      description: 'Una aplicación móvil que permite a los usuarios reservar mesas en restaurantes, ver menús y dejar reseñas.',
      image: 'https://images.unsplash.com/photo-1620287341260-a9ecadfe7a17?q=80&w=2940&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/reservas'
    },
    {
      title: 'Plataforma de Cursos en Línea',
      description: 'Un sitio web para crear, gestionar y vender cursos en línea, con soporte para videos, cuestionarios y certificados.',
      image: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?q=80&w=2940&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/cursos'
    },
    {
      title: 'Herramienta de Análisis de Datos',
      description: 'Una herramienta web para analizar grandes volúmenes de datos, con visualizaciones interactivas y exportación de informes.',
      image: 'https://images.unsplash.com/photo-1566207474742-de921626ad0c?q=80&w=2940&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/analisis'
    },
    {
      title: 'Red Social para Artistas',
      description: 'Una red social dedicada a artistas, donde pueden compartir sus obras, colaborar en proyectos y conectarse con otros creativos.',
      image: 'https://images.unsplash.com/photo-1519337265831-281ec6cc8514?q=80&w=2940&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/artistas'
    },
    {
      title: 'Sistema de Monitoreo de Energía',
      description: 'Una plataforma IoT para monitorear el consumo de energía en hogares y empresas, con alertas y recomendaciones de ahorro.',
      image: 'https://plus.unsplash.com/premium_photo-1674720518057-ef8464d1568e?q=80&w=3087&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', // Imagen de ejemplo
      link: 'https://www.ejemplo.com/energia'
    }
  ];
}
