import { useBrand } from "../brand/BrandContext";
import { cn } from "./ui/utils";

/** The brand logo with its name. Which brand is shown comes from who is signed in. */
export function BrandMark({ size = "md", showText = true, className }) {
  const brand = useBrand();
  return (
    <span
      className={cn("gt-brand", `gt-brand--${size}`, className)}
      data-brand={brand.key}
      {...(showText ? {} : { role: "img", "aria-label": brand.name })}
    >
      <img className="gt-brand__logo" src={brand.logo} alt="" decoding="async" draggable={false} />
      {showText ? <span className="gt-brand__text">{brand.name}</span> : null}
    </span>
  );
}
export default BrandMark;
