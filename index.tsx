import '@angular/compiler'; // Required for JIT compilation in Applet environment
import { bootstrapApplication } from '@angular/platform-browser';
import { provideZonelessChangeDetection } from '@angular/core';
import { AppComponent } from './src/app.component';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './src/app.routes'; // Import your app routes

bootstrapApplication(AppComponent, {
  providers: [
    provideZonelessChangeDetection(),
    provideHttpClient(),
    provideRouter(routes, withHashLocation()) // Use withHashLocation for Applet environment
  ],
}).catch((err) => console.error(err));

// AI Studio always uses an `index.tsx` file for all project types.
