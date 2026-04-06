import { Component } from '@angular/core';
import { SmartAuditDemoComponent } from './smart-audit-demo/smart-audit-demo.component';

@Component({
  selector: 'app-root',
  imports: [SmartAuditDemoComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
