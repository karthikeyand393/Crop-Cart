import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";

export function useWeather(city: string = "San Francisco") {
  return useQuery({
    queryKey: [api.weather.get.path, city],
    queryFn: async () => {
      const url = buildUrl(api.weather.get.path, { city });
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch weather");
      return api.weather.get.responses[200].parse(await res.json());
    },
  });
}
