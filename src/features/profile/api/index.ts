import { client } from '@/lib/client';
import type { TProfileData } from '../utils/form-schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ParsedResume } from '@/server/services/parse-profile';

export const useProfiles = () => {
  return useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const response = await client.profile.getProfiles.$get();
      return await response.json();
    }
  });
};

export const useProfile = (id: string) => {
  return useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const response = await client.profile.getProfile.$get({ id });
      return await response.json();
    },
    enabled: !!id
  });
};

export const useCreateProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: TProfileData) => {
      const response = await client.profile.createProfile.$post(data);
      return await response.json();
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['profiles']
      });
    }
  });
};

export const useUpdateProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: TProfileData & { id: string }) => {
      const { id, ...rest } = data;
      const response = await client.profile.updateProfile.$post({
        id,
        ...rest
      });
      return await response.json();
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['profiles']
      });
    }
  });
};

export const useDeleteProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await client.profile.deleteProfile.$post({ id });
      return await response.json();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] });
    }
  });
};

/** Resume text → profile draft (nothing is saved). */
export const useParseResume = () => {
  return useMutation({
    mutationFn: async (text: string) => {
      const response = await client.profile.parseResume.$post({ text });
      return (await response.json()) as ParsedResume;
    }
  });
};
