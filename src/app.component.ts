import { ChangeDetectionStrategy, Component, signal, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { GeminiService, RunnerInput } from './services/gemini.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser'; // For rendering markdown as HTML
import { marked } from 'marked'; // Import the marked library

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements OnInit {
  runnerForm!: FormGroup;
  trainingPlan = signal<SafeHtml | null>(null);
  rawTrainingPlanText = signal<string | null>(null); // New signal for raw markdown text
  loading = signal<boolean>(false);
  error = signal<string | null>(null);
  saveMessage = signal<string | null>(null); // New signal for save/export messages

  geminiService = inject(GeminiService);
  sanitizer = inject(DomSanitizer);

  ngOnInit(): void {
    this.runnerForm = new FormGroup({
      currentLevel: new FormControl('Intermediate', Validators.required),
      targetRace: new FormControl('Half-Marathon', Validators.required),
      weeklyMileage: new FormControl(30, [Validators.required, Validators.min(10), Validators.max(200)]),
      longRunDistance: new FormControl(10, [Validators.required, Validators.min(5), Validators.max(100)]),
      targetPace: new FormControl('6:00 min/km', [Validators.required, Validators.pattern(/^\d{1,2}:[0-5]\d(\s*min\/km)?$/i)]),
      injuryHistory: new FormControl('None'),
      preferredTechniques: new FormControl([]), // Multi-select, will handle conversion to array
    });
  }

  async generatePlan(): Promise<void> {
    if (this.runnerForm.invalid) {
      this.error.set('Please fill in all required fields correctly.');
      // Mark all fields as touched to display validation errors
      this.runnerForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.trainingPlan.set(null);
    this.rawTrainingPlanText.set(null); // Clear raw text on new generation
    this.error.set(null);
    this.saveMessage.set(null);

    try {
      const formValue = this.runnerForm.value;
      const runnerInput: RunnerInput = {
        currentLevel: formValue.currentLevel,
        targetRace: formValue.targetRace,
        weeklyMileage: formValue.weeklyMileage,
        longRunDistance: formValue.longRunDistance,
        targetPace: formValue.targetPace,
        injuryHistory: formValue.injuryHistory,
        preferredTechniques: Array.isArray(formValue.preferredTechniques)
          ? formValue.preferredTechniques
          : [formValue.preferredTechniques].filter(Boolean), // Ensure it's an array
      };

      const markdownText = await this.geminiService.generateTrainingPlan(runnerInput);
      this.rawTrainingPlanText.set(markdownText); // Store raw markdown text

      // Use marked library for robust markdown to HTML conversion
      const htmlContent = marked.parse(markdownText);
      this.trainingPlan.set(this.sanitizer.bypassSecurityTrustHtml(`<div class="prose max-w-none">${htmlContent}</div>`));
    } catch (err: unknown) {
      let errorMessage = 'An unexpected error occurred. Please try again.';
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (typeof err === 'string') {
        errorMessage = err;
      }
      this.error.set(errorMessage);
    } finally {
      this.loading.set(false);
    }
  }

  async saveAndExportPlan(): Promise<void> {
    const planText = this.rawTrainingPlanText();
    if (!planText) {
      this.saveMessage.set('Nema plana za spremanje ili izvoz.');
      setTimeout(() => this.saveMessage.set(null), 3000);
      return;
    }

    let contentDiv: HTMLDivElement | null = null;

    try {
      localStorage.setItem('raramuriStriveTrainingPlan_latest', planText);

      const { jsPDF } = await import('jspdf');
      await import('html2canvas');

      const doc = new jsPDF();

      // 1. Add Header and Logo
      const logoSvgBase64 = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGcgc3Ryb2tlPSIjMzc0MTUxIiBzdHJva2Utd2lkdGg9IjYiIGZpbGw9Im5vbmUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PGNpcmNsZSBjeD0iNTAiIGN5PSIyMCIgcj0iMTAiLz48cGF0aCBkPSJNNTAgMzAgTDUwIDYwIi8+PHBhdGggZD0iTTUwIDQ1IEwgMzAgMzAiLz48cGF0aCBkPSJNNTAgNDUgTCA3MCAzMCIvPjxwYXRoIGQ9Ik01MCA2MCBMIDMwIDkwIi8+PHBhdGggZD0iTTUwIDYwIEwgNzAgOTAiLz48L2c+PC9zdmc+';
      const appName = 'RarámuriStrive AI Running Coach';

      doc.addImage(logoSvgBase64, 'SVG', 15, 12, 18, 18);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor('#3730a3'); // Tailwind Indigo-700
      doc.text(appName, 40, 22);
      doc.setDrawColor(224, 224, 224);
      doc.line(15, 32, doc.internal.pageSize.getWidth() - 15, 32);

      const contentStartY = 40;

      // 2. Prepare HTML content for rendering
      contentDiv = document.createElement('div');
      contentDiv.style.position = 'absolute';
      contentDiv.style.left = '-9999px';
      contentDiv.style.width = '190mm'; // Fixed width for consistent rendering
      contentDiv.style.padding = '10px';
      contentDiv.style.visibility = 'hidden';

      // 3. Inject specific styles for PDF rendering consistency
      const style = document.createElement('style');
      style.innerHTML = `
        body { font-family: Helvetica, Arial, sans-serif; line-height: 1.6; color: #374151; }
        h1, h2, h3 { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1e3a8a; line-height: 1.3; }
        h1 { font-size: 24px; font-weight: bold; }
        /* Style for weekly sections (e.g., "Tjedan 1") */
        h2 {
          font-size: 20px;
          font-weight: bold;
          color: #3730a3;
          border-bottom: 2px solid #c7d2fe;
          padding-bottom: 8px;
          margin-top: 2rem; /* Ensures consistent spacing between weeks */
          margin-bottom: 1.5rem;
        }
        /* Style for subsections like Goals, Schedule */
        h3 {
          font-size: 16px;
          font-weight: bold;
          color: #1e40af;
          margin-top: 1.5rem;
          margin-bottom: 1rem;
        }
        /* Prominent styling for lists that follow a subsection title (e.g., Weekly Goals) */
        h3 + ul {
          background-color: #eef2ff; /* Light indigo background */
          border-left: 4px solid #4f46e5; /* Indigo accent border */
          padding: 1rem 1rem 1rem 1.5rem;
          border-radius: 4px;
          margin-top: -0.5rem; /* Pull it closer to the heading */
        }
        /* Clearer breakdown for daily schedules within paragraphs */
        p { margin-bottom: 1rem; }
        p > strong:first-child {
          color: #1f2937;
          font-weight: 600; /* Semibold for emphasis */
        }
        /* General list styling */
        ul, ol { margin-bottom: 1.5rem; padding-left: 25px; }
        li { margin-bottom: 0.75rem; padding-left: 5px; }
        /* Consistent table styling */
        table { border-collapse: collapse; width: 100%; margin-bottom: 1.5rem; font-size: 12px; }
        th, td { border: 1px solid #e5e7eb; text-align: left; padding: 10px; }
        th { background-color: #eef2ff; font-weight: bold; color: #3730a3; }
        strong { font-weight: bold; }
        em { font-style: italic; }
      `;
      contentDiv.appendChild(style);

      const contentWrapper = document.createElement('div');
      contentWrapper.innerHTML = marked.parse(planText);
      contentDiv.appendChild(contentWrapper);

      document.body.appendChild(contentDiv);

      await new Promise(resolve => setTimeout(resolve, 100)); // Wait for render

      // 4. Render to PDF
      doc.html(contentDiv, {
        callback: function (pdfDoc) {
          pdfDoc.save('RaramuriStrive_Training_Plan.pdf');
        },
        x: 10,
        y: contentStartY,
        html2canvas: {
          scale: 0.75, // Adjust scale to fit A4 page width better
          windowWidth: contentDiv.scrollWidth,
        },
        width: doc.internal.pageSize.getWidth() - 20, // Content width on PDF
        windowWidth: contentDiv.scrollWidth, // Width for html2canvas to render
      });

      this.saveMessage.set('Plan uspješno spremljen i izvezen kao PDF!');
    } catch (error) {
      console.error('Greška prilikom spremanja/izvoza plana:', error);
      this.saveMessage.set('Došlo je do greške prilikom spremanja ili izvoza plana.');
    } finally {
      setTimeout(() => this.saveMessage.set(null), 5000);
      if (contentDiv && document.body.contains(contentDiv)) {
        document.body.removeChild(contentDiv);
      }
    }
  }

  exportAsText(): void {
    const planText = this.rawTrainingPlanText();
    if (!planText) {
      this.saveMessage.set('Nema plana za izvoz kao tekst.');
      setTimeout(() => this.saveMessage.set(null), 3000);
      return;
    }

    try {
      const blob = new Blob([planText], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'RaramuriStrive_Training_Plan.txt';
      document.body.appendChild(link); // Required for Firefox
      link.click();
      document.body.removeChild(link); // Clean up
      URL.revokeObjectURL(link.href); // Free up memory

      this.saveMessage.set('Plan uspješno izvezen kao tekstualna datoteka!');
    } catch (error) {
      console.error('Greška prilikom izvoza plana kao tekst:', error);
      this.saveMessage.set('Došlo je do greške prilikom izvoza plana kao tekst.');
    } finally {
      setTimeout(() => this.saveMessage.set(null), 5000);
    }
  }
}