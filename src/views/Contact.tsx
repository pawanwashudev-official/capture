import {
  ArrowUpRight, BriefcaseBusiness, CalendarDays, Globe2,
  Mail, MessageCircle, Newspaper, Scale, ShieldAlert, UserRound
} from 'lucide-react';

const primaryContacts = [
  { label: 'General enquiries', address: 'contact@neubofy.in', description: 'Product questions, partnerships and general messages', Icon: Mail },
  { label: 'Product help', address: 'support@neubofy.in', description: 'Help using Capture or reporting a product issue', Icon: MessageCircle },
  { label: 'Feedback', address: 'feedback@neubofy.in', description: 'Suggestions, ideas and product feedback', Icon: MessageCircle },
];

const specialistContacts = [
  { label: 'Security and incidents', address: 'security@neubofy.in', Icon: ShieldAlert },
  { label: 'Services', address: 'services@neubofy.in', Icon: BriefcaseBusiness },
  { label: 'Press and media', address: 'press@neubofy.in', Icon: Newspaper },
  { label: 'Legal', address: 'legal@neubofy.in', Icon: Scale },
  { label: 'Direct / CEO', address: 'ceo@neubofy.in', Icon: UserRound },
];

const socialLinks = [
  { label: 'Website', detail: 'neubofy.in', url: 'https://neubofy.in', mark: 'N' },
  { label: 'GitHub', detail: 'github.com/neubofy', url: 'https://github.com/neubofy', mark: 'GH' },
  { label: 'Instagram', detail: '@neubofy', url: 'https://instagram.com/neubofy', mark: 'IG' },
  { label: 'Facebook', detail: '@neubofy', url: 'https://facebook.com/neubofy', mark: 'f' },
  { label: 'X', detail: '@neubofy', url: 'https://x.com/neubofy', mark: 'X' },
  { label: 'Telegram', detail: 't.me/neubofy', url: 'https://t.me/neubofy', mark: 'TG' },
];

const Contact = () => (
  <article className="info-page contact-page contact-page-premium">
    <header className="info-page-heading contact-heading">
      <span className="info-kicker">CONTACT NEUBOFY</span>
      <h1>Tell us what you need.</h1>
      <p>Whether you are using Capture, exploring a partnership or getting in touch with me about the project, there is a direct route below. Choose the one that best matches your message.</p>
    </header>

    <section className="contact-first-row" aria-label="Main contact options">
      <div className="contact-primary-panel">
        <span className="contact-panel-kicker">START HERE · GENERAL ENQUIRIES</span>
        <h2>Not sure who to contact?</h2>
        <p>Send your message to Neubofy’s general contact address. It is the right place for product questions, business enquiries and anything that does not need a specialist department.</p>
        <a className="contact-primary-email" href="mailto:contact@neubofy.in">contact@neubofy.in <ArrowUpRight size={17} /></a>
      </div>
      <a className="contact-booking-card contact-booking-premium" href="https://booking.neubofy.in" target="_blank" rel="noopener noreferrer">
        <span className="contact-card-icon"><CalendarDays size={21} /></span>
        <span><strong>Prefer to talk?</strong><small>Book a time through Neubofy Booking.</small></span>
        <ArrowUpRight size={20} />
      </a>
    </section>

    <section className="contact-section contact-section-premium">
      <div className="info-section-heading">
        <span className="info-kicker">EMAIL THE RIGHT TEAM</span>
        <h2>Neubofy departments</h2>
        <p className="contact-section-description">A few direct addresses, so your message reaches the right place.</p>
      </div>
      <div className="contact-primary-grid">
        {primaryContacts.map(({ label, address, description, Icon }) => (
          <a className="contact-primary-card" href={`mailto:${address}`} key={address}>
            <span className="contact-option-icon"><Icon size={18} /></span>
            <span className="contact-option-copy"><strong>{label}</strong><small>{description}</small><b>{address}</b></span>
            <ArrowUpRight size={15} />
          </a>
        ))}
      </div>
      <div className="contact-specialist-list">
        {specialistContacts.map(({ label, address, Icon }) => (
          <a href={`mailto:${address}`} key={address}>
            <span className="contact-specialist-icon"><Icon size={16} /></span>
            <span>{label}</span>
            <strong>{address}</strong>
            <ArrowUpRight size={14} />
          </a>
        ))}
      </div>
    </section>

    <section className="contact-section contact-section-premium">
      <div className="info-section-heading">
        <span className="info-kicker">A DIRECT LINE TO THE DEVELOPER</span>
        <h2>Contact me</h2>
        <p className="contact-section-description">I’m Pawan Washudev, the developer behind Capture. For a project-specific conversation or development-related message, you can reach me here.</p>
      </div>
      <div className="contact-developer-panel">
        <div className="contact-developer-identity">
          <span className="contact-developer-avatar">PW</span>
          <span><strong>Pawan Washudev</strong><small>Developer · Capture by Neubofy</small></span>
        </div>
        <div className="contact-developer-emails">
          <a href="mailto:pawanwashudev@neubofy.in"><span>Work email</span><strong>pawanwashudev@neubofy.in</strong><ArrowUpRight size={14} /></a>
          <a href="mailto:pawanwashudev@gmail.com"><span>Personal email</span><strong>pawanwashudev@gmail.com</strong><ArrowUpRight size={14} /></a>
        </div>
        <div className="contact-developer-profiles">
          <a href="https://github.com/pawanwashudev-official" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight size={13} /></a>
          <a href="https://gravatar.com/pawanwashudevofficial" target="_blank" rel="noopener noreferrer">Gravatar <ArrowUpRight size={13} /></a>
        </div>
      </div>
    </section>

    <section className="contact-section contact-section-premium">
      <div className="info-section-heading">
        <span className="info-kicker">AROUND THE WEB</span>
        <h2>Neubofy online</h2>
      </div>
      <div className="contact-social-grid">
        {socialLinks.map(({ label, detail, url, mark }) => (
          <a href={url} target="_blank" rel="noopener noreferrer" key={url}>
            <span className="contact-social-mark" aria-hidden="true">{mark}</span>
            <span><strong>{label}</strong><small>{detail}</small></span>
            <ArrowUpRight size={14} />
          </a>
        ))}
      </div>
    </section>
  </article>
);

export default Contact;
