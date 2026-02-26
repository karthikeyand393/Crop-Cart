import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { useEffect, useState } from "react";

export function useWeather() {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCoords({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          });
        },
        (error) => {
          console.error("Geolocation error:", error);
        }
      );
    }
  }, []);

  const query = useQuery({
    queryKey: [api.weather.get.path, coords?.lat, coords?.lon],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (coords) {
        params.append("lat", coords.lat.toString());
        params.append("lon", coords.lon.toString());
      }
      const res = await fetch(`${api.weather.get.path}?${params.toString()}`);
      if (!res.ok) throw new Error("Weather fetch failed");
      return api.weather.get.responses[200].parse(await res.json());
    },
    enabled: true,
    refetchInterval: 300000, // 5 minutes
  });

  return {
    ...query,
    coords,
  };
}
