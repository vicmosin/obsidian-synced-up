import React from "react";
import { Composition } from "remotion";
import { HowItWorks } from "./HowItWorks";

export const Root: React.FC = () => (
  <Composition id="HowItWorks" component={HowItWorks} durationInFrames={400} fps={30} width={960} height={480} />
);
