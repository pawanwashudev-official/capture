import {
  ArrowRight, Building2, BriefcaseBusiness, ClipboardCheck, PackageCheck,
  ShoppingBag, ShieldCheck, Truck, Users, Wrench
} from 'lucide-react';
import { Link } from 'react-router-dom';

const cases = [
  {
    number: '01',
    category: 'Buying something second-hand',
    title: 'Before you travel or send the money',
    description: 'I would use Capture when I am checking a phone, laptop, camera, bike or appliance being sold by someone I have only spoken to online. Instead of asking for another old listing picture, I can send a request for the seller to show the actual item through a fresh camera capture.',
    examples: 'Used phones and laptops · Cars and bikes · Cameras · Furniture · Appliances',
    Icon: ShoppingBag,
  },
  {
    number: '02',
    category: 'Selling an item',
    title: 'Show a buyer what is in front of you now',
    description: 'If I were selling something remotely, I could receive a request from a serious buyer and capture the item as it currently looks. It gives the conversation a specific request and a returned file with capture details, rather than another unlabelled image in the chat.',
    examples: 'Marketplace listings · Direct WhatsApp sales · Collectibles · Electronics',
    Icon: PackageCheck,
  },
  {
    number: '03',
    category: 'Renting a home or workspace',
    title: 'See the place before making the trip',
    description: 'When I am looking at a flat, PG, hostel room, office or shop in another area, I can ask the owner or caretaker for a current view. I would use it to check the room, fittings, entrance, parking or the particular corner I want to see before arranging a visit.',
    examples: 'Rental flats · PG and hostel rooms · Offices · Shops · Warehouses',
    Icon: Building2,
  },
  {
    number: '04',
    category: 'Property and construction',
    title: 'Get an update from a site you cannot visit',
    description: 'For a renovation, building project or property that I manage from a distance, I can request a fresh view from the person at the location. It is useful when I want to see the present state of a room, wall, roof, installation or work area without relying only on a verbal update.',
    examples: 'Construction progress · Renovations · New fittings · Property inspections',
    Icon: Building2,
  },
  {
    number: '05',
    category: 'Vehicle checks',
    title: 'Ask for a current look at a vehicle',
    description: 'If a car or bike is parked with a driver, at a workshop or in another city, I can ask someone there to capture its current condition. I might ask for the bodywork, dashboard, odometer or a particular part to be shown.',
    examples: 'Cars and motorcycles · Fleet vehicles · Workshop visits · Odometer views',
    Icon: Truck,
  },
  {
    number: '06',
    category: 'Delivery and received goods',
    title: 'Look at a parcel or item at the point of handover',
    description: 'When a package, shipment or supplied item needs to be checked, I can ask the person handling it to capture the parcel, label or visible condition while it is there. This can help keep a delivery conversation tied to the item being discussed.',
    examples: 'Parcel condition · Packaging · Received stock · Visible damage · Wrong item',
    Icon: Truck,
  },
  {
    number: '07',
    category: 'Repairs and maintenance',
    title: 'See the equipment before and after a service',
    description: 'I can send a request to a technician or service person who is already at the site. It is a practical way to ask for a view of the appliance, machine, installation or repair area that we are discussing.',
    examples: 'AC and appliance repairs · Electrical work · Solar installations · Plumbing',
    Icon: Wrench,
  },
  {
    number: '08',
    category: 'Field teams and site visits',
    title: 'Get a visual update from someone on the ground',
    description: 'If a team member is visiting a branch, client site or work location, I can create a named request for the specific view I need. The person can open the link in their browser and return the capture without setting up a separate Capture account.',
    examples: 'Site visits · Installation checks · Field inspections · Remote coordination',
    Icon: ClipboardCheck,
  },
  {
    number: '09',
    category: 'Shops and business operations',
    title: 'Check what is happening at a branch',
    description: 'For a shop, showroom, restaurant or small business, I can ask the person on duty for a current view of the counter, display, opening setup or a particular area. It is useful when I am coordinating operations from somewhere else.',
    examples: 'Store opening · Display setup · Counter checks · Branch updates',
    Icon: BriefcaseBusiness,
  },
  {
    number: '10',
    category: 'Stock and inventory',
    title: 'Ask for a current view of stock',
    description: 'When stock is stored at another location, I can request a capture of the shelves, cartons, batch labels or a particular item. This gives the person a clear task and gives me a file I can match to that request later.',
    examples: 'Warehouse stock · Retail shelves · Batch labels · Equipment inventory',
    Icon: PackageCheck,
  },
  {
    number: '11',
    category: 'Meters and physical readings',
    title: 'Get a fresh look at a reading or display',
    description: 'If I need someone to check a physical meter or machine display, I can ask for a current camera capture of the exact reading. This is handy when the person responsible for the location is not the person maintaining the records.',
    examples: 'Electricity and water meters · Fuel gauges · Machine displays · Control panels',
    Icon: ShieldCheck,
  },
  {
    number: '12',
    category: 'Local issues and public work',
    title: 'Ask someone nearby to show the situation',
    description: 'When I hear about a damaged road, a blocked drain, a streetlight issue or work happening in a neighbourhood, I can send a request to someone at the location. The capture can include location and server-time context with the returned file.',
    examples: 'Road conditions · Streetlights · Drainage · Public works · Local infrastructure',
    Icon: Users,
  },
  {
    number: '13',
    category: 'Events and venues',
    title: 'Check a venue or setup before arriving',
    description: 'If I am organising an event or coordinating with a venue, I can request a fresh view of the room, stage, seating, entrance or setup. It helps answer a practical question without waiting for someone to find and send the right photo.',
    examples: 'Event halls · Meeting rooms · Stage setup · Seating · Venue readiness',
    Icon: Users,
  },
  {
    number: '14',
    category: 'Family and personal coordination',
    title: 'Ask for a specific view when you are away',
    description: 'I can also use it for ordinary coordination with people I know: checking a repair at home, looking at an item someone found, or asking a family member to show a particular thing while I am away. The request name helps make it clear what I asked them to capture.',
    examples: 'Home repairs · Items left behind · Stored belongings · Personal errands',
    Icon: Users,
  },
];

const UseCases = () => (
  <article className="info-page use-cases-page use-cases-editorial">
    <header className="info-page-heading use-cases-heading">
      <span className="info-kicker">WHEN I WOULD USE CAPTURE</span>
      <h1>Sometimes, you need to see it as it is now.</h1>
      <p>I built Capture for those moments when someone is describing an item, place or situation from somewhere else, and I need to see it for myself. I create a named request, share one link, and the person at the location makes a fresh camera capture. They send the resulting .capture file back to me, and I can open it in the browser where I created the request.</p>
      <Link className="use-cases-primary-link" to="/">Create a photo request <ArrowRight size={16} aria-hidden="true" /></Link>
    </header>

    <section className="use-cases-intro-strip" aria-label="Capture at a glance">
      <div><strong>Ask for a fresh view</strong><span>Describe what you want the other person to show.</span></div>
      <div><strong>Share a request link</strong><span>The recipient opens it in a supported browser.</span></div>
      <div><strong>Keep the returned file</strong><span>Open and check the capture record yourself.</span></div>
    </section>

    <section className="info-section use-cases-section">
      <div className="info-section-heading">
        <span className="info-kicker">WAYS TO USE IT</span>
        <h2>Here are the situations I had in mind.</h2>
        <p className="use-cases-section-copy">These are not separate tools or modes. They are everyday jobs that can all start with the same kind of request.</p>
      </div>
      <div className="use-case-grid use-case-grid-premium">
        {cases.map(({ number, category, title, description, examples, Icon }) => (
          <article className="use-case-card use-case-card-premium" key={number}>
            <div className="use-case-card-top">
              <span className="use-case-icon"><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="use-case-number">{number}</span>
            </div>
            <span className="use-case-category">{category}</span>
            <h3>{title}</h3>
            <p>{description}</p>
            <div className="use-case-examples"><span>YOU MIGHT USE IT FOR</span>{examples}</div>
          </article>
        ))}
      </div>
    </section>

    <section className="use-cases-next-step">
      <div>
        <span className="info-kicker">HAVE SOMETHING SPECIFIC IN MIND?</span>
        <h2>Make the request about the thing you need to see.</h2>
        <p>Give the request a clear name, share the link with the person at the location, and ask them to show the detail that matters to you. The same flow works whether it is a vehicle, a room, a parcel or a work site.</p>
      </div>
      <Link to="/">Create request <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
    <p className="info-page-cta">I explain the capture process and technical details on the <Link to="/about/">About Capture page <ArrowRight size={15} /></Link>.</p>
  </article>
);

export default UseCases;
