import { Component } from '@angular/core';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-auth-hero',
  imports: [IconComponent],
  template: `
    <section class="auth-hero">
      <div class="row" style="gap:12px">
        <div class="brand-mark"><app-icon name="shirt" [size]="22" /></div>
        <strong style="font-size:19px;letter-spacing:-.02em">WearShop</strong>
      </div>
      <div>
        <h2>Run your clothing shop with confidence.</h2>
        <p>Inventory, billing and reports in one fast, simple workspace built for your store.</p>
        <div class="feat">
          <div><app-icon name="box" /> Track stock by size, with red low-stock alerts</div>
          <div><app-icon name="receipt" /> Professional invoices in seconds</div>
          <div><app-icon name="chart" /> Daily to yearly sales reports</div>
        </div>
      </div>
      <div class="rack" aria-hidden="true">
        <div class="rail"></div>
        <div class="hang"><app-icon name="shirt" /><span>Shirts</span></div>
        <div class="hang"><app-icon name="shirt" /><span>T-Shirts</span></div>
        <div class="hang"><app-icon name="pants" /><span>Jeans</span></div>
        <div class="hang"><app-icon name="shorts" /><span>Shorts</span></div>
        <div class="hang"><app-icon name="tag" /><span>Innerwear</span></div>
      </div>
    </section>`
})
export class AuthHeroComponent {}
