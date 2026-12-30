import React from "react";

type FadeInProps = {
  children: React.ReactNode;
  className?: string;
  /** One-shot region clip for Overview-style inserts. Cards inside stay full size. */
  clip?: boolean;
};

const FadeIn: React.FC<FadeInProps> = ({ children, className, clip = false }) => (
  <div
    className={["mmt-fade-in", clip ? "mmt-fade-in-clip" : undefined, className]
      .filter(Boolean)
      .join(" ")}
  >
    {children}
  </div>
);

export default FadeIn;
