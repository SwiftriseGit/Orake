export default function ContactMap() {
  return (
    <div className="rounded-3xl overflow-hidden border border-gray-100 shadow-sm w-full h-[280px] sm:h-[380px] lg:h-[440px]">
      <div className="relative h-full w-full bg-gray-100">
        <iframe
          title="Orake Location"
          src="https://www.google.com/maps/embed?pb=!1m17!1m12!1m3!1d1556.8109612112873!2d83.63496091363399!3d21.346377235761754!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m2!1m1!2zMjHCsDIwJzQ2LjkiTiA4M8KwMzgnMDguNCJF!5e0!3m2!1sen!2sin!4v1796884808759!5m2!1sen!2sin"
          width="100%"
          height="100%"
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="transition-all duration-500"
        />
      </div>
    </div>
  );
}
