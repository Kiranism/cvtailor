/**
 * Ground-truth resumes for the import eval. Each fixture is rendered through
 * every app template to a real PDF, then extracted + parsed exactly like the
 * import flow, and the parse is scored against this data.
 *
 * Shape = the resume editor schema (what templates render). Descriptions use
 * the app's "- " bullet format; **bold** markers are presentational only.
 */
import type { TResumeEditFormValues } from '@/features/resume/utils/form-schema';

export type Fixture = { id: string; resume: TResumeEditFormValues };

export const FIXTURES: Fixture[] = [
  {
    // Senior engineer: current role, month dates, metrics in bullets.
    id: 'engineer',
    resume: {
      personal_details: {
        resume_job_title: 'Senior Backend Engineer',
        fname: 'Ethan',
        lname: 'Carter',
        email: 'ethan.carter@example.com',
        phone: '+1 (415) 555-0198',
        city: 'San Francisco',
        country: 'USA',
        linkedin: 'linkedin.com/in/ethancarter',
        github: 'github.com/ethancarter',
        website: 'ethancarter.dev',
        summary:
          'Backend engineer with 9 years of experience building distributed systems in Go and Python. Scaled payment infrastructure to 40M requests per day and led a platform team of 5.'
      },
      jobs: [
        {
          jobTitle: 'Senior Backend Engineer',
          employer: 'Stripe',
          city: 'San Francisco',
          startDate: '2021-03',
          endDate: '',
          description:
            '- Scaled the payouts API from 8M to **40M requests per day** while holding p99 latency under 120 ms.\n- Led a platform team of 5 engineers through a Kafka migration with zero downtime.\n- Designed an idempotency layer that cut duplicate charges by 93%.'
        },
        {
          jobTitle: 'Software Engineer',
          employer: 'Shopify',
          city: 'Ottawa',
          startDate: '2017-06',
          endDate: '2021-02',
          description:
            '- Built the inventory sync service in Go, processing 2.5M events per hour.\n- Reduced checkout API error rate from 0.8% to 0.1% by adding circuit breakers.'
        },
        {
          jobTitle: 'Junior Developer',
          employer: 'Kinaxis',
          city: 'Ottawa',
          startDate: '2015-09',
          endDate: '2017-05',
          description:
            '- Maintained Python ETL jobs feeding the supply-chain planning engine.\n- Wrote integration tests that raised coverage from 41% to 78%.'
        }
      ],
      educations: [
        {
          school: 'University of Waterloo',
          degree: 'BMath',
          field: 'Computer Science',
          city: 'Waterloo',
          startDate: '2011-09',
          endDate: '2015-06',
          description: '- Dean’s Honours List, 4 terms.'
        }
      ],
      projects: [
        {
          name: 'rate-limiter-go',
          link: 'github.com/ethancarter/rate-limiter-go',
          description:
            'Token-bucket rate limiter library for Go with Redis backend; 1.2k GitHub stars.'
        }
      ],
      skills: [
        { skill_name: 'Go', proficiency_level: '' },
        { skill_name: 'Python', proficiency_level: '' },
        { skill_name: 'Distributed Systems', proficiency_level: '' },
        { skill_name: 'PostgreSQL', proficiency_level: '' },
        { skill_name: 'Kafka', proficiency_level: '' }
      ],
      tools: [
        { tool_name: 'Kubernetes', proficiency_level: '' },
        { tool_name: 'Terraform', proficiency_level: '' },
        { tool_name: 'Datadog', proficiency_level: '' }
      ],
      languages: [
        { lang_name: 'English', proficiency_level: 'Native' },
        { lang_name: 'French', proficiency_level: 'Conversational' }
      ],
      hiddenSections: []
    }
  },
  {
    // Marketer: promotion inside one employer (two roles, same company),
    // year-only dates, international phone, two-letter first name.
    id: 'marketer',
    resume: {
      personal_details: {
        resume_job_title: 'Growth Marketing Lead',
        fname: 'Li',
        lname: 'Wei',
        email: 'li.wei@example.co.uk',
        phone: '+44 20 7946 0958',
        city: 'London',
        country: 'United Kingdom',
        linkedin: 'linkedin.com/in/liwei-growth',
        github: '',
        website: '',
        summary:
          'Growth marketer who builds lifecycle and paid acquisition programs for B2B SaaS. Grew trial-to-paid conversion from 9% to 14% at Monzo Business.'
      },
      jobs: [
        {
          jobTitle: 'Growth Marketing Lead',
          employer: 'Monzo',
          city: 'London',
          startDate: '2022',
          endDate: '2024',
          description:
            '- Owned a £1.8M annual paid acquisition budget across Google, LinkedIn and Meta.\n- Grew trial-to-paid conversion from 9% to 14% with a 6-email onboarding sequence.'
        },
        {
          jobTitle: 'Senior Marketing Manager',
          employer: 'Monzo',
          city: 'London',
          startDate: '2019',
          endDate: '2022',
          description:
            '- Launched the Monzo Business referral program, which drove 22,000 sign-ups in its first year.\n- Managed 3 marketers and an external agency.'
        },
        {
          jobTitle: 'Marketing Executive',
          employer: 'Deliveroo',
          city: 'London',
          startDate: '2016',
          endDate: '2019',
          description:
            '- Ran city-launch campaigns in 12 UK cities.\n- Built the first marketing attribution dashboard in Looker.'
        }
      ],
      educations: [
        {
          school: 'London School of Economics',
          degree: 'BSc',
          field: 'Management',
          city: 'London',
          startDate: '2013',
          endDate: '2016',
          description: ''
        }
      ],
      projects: [],
      skills: [
        { skill_name: 'Lifecycle Marketing', proficiency_level: '' },
        { skill_name: 'Paid Acquisition', proficiency_level: '' },
        { skill_name: 'SQL', proficiency_level: '' },
        { skill_name: 'A/B Testing', proficiency_level: '' }
      ],
      tools: [
        { tool_name: 'HubSpot', proficiency_level: '' },
        { tool_name: 'Looker', proficiency_level: '' },
        { tool_name: 'Braze', proficiency_level: '' }
      ],
      languages: [
        { lang_name: 'English', proficiency_level: 'Fluent' },
        { lang_name: 'Mandarin', proficiency_level: 'Native' }
      ],
      hiddenSections: []
    }
  },
  {
    // New grad: one internship, project-heavy, degree in progress.
    id: 'new-grad',
    resume: {
      personal_details: {
        resume_job_title: 'Software Engineering Student',
        fname: 'Ana',
        lname: 'Souza',
        email: 'ana.souza@example.edu',
        phone: '(617) 555-0143',
        city: 'Boston',
        country: 'USA',
        linkedin: 'linkedin.com/in/anasouza',
        github: 'github.com/anasouza',
        website: '',
        summary: ''
      },
      jobs: [
        {
          jobTitle: 'Software Engineering Intern',
          employer: 'HubSpot',
          city: 'Cambridge',
          startDate: '2025-06',
          endDate: '2025-08',
          description:
            '- Added CSV export to the reporting dashboard, used by 3,400 customers in the first month.\n- Fixed 14 accessibility bugs flagged by the axe audit.'
        }
      ],
      educations: [
        {
          school: 'Northeastern University',
          degree: 'BS',
          field: 'Computer Science',
          city: 'Boston',
          startDate: '2022-09',
          endDate: '',
          description: '- GPA 3.8/4.0'
        }
      ],
      projects: [
        {
          name: 'CampusEats',
          link: 'github.com/anasouza/campuseats',
          description:
            '- Next.js food-ordering app for 4 campus cafés with Stripe checkout.\n- 600 weekly active students during the spring semester.'
        },
        {
          name: 'Pathfinder Visualizer',
          link: 'github.com/anasouza/pathfinder',
          description:
            '- Interactive A* and Dijkstra visualizer built with React and Canvas.'
        }
      ],
      skills: [
        { skill_name: 'TypeScript', proficiency_level: '' },
        { skill_name: 'React', proficiency_level: '' },
        { skill_name: 'Java', proficiency_level: '' },
        { skill_name: 'SQL', proficiency_level: '' }
      ],
      tools: [
        { tool_name: 'Git', proficiency_level: '' },
        { tool_name: 'Figma', proficiency_level: '' }
      ],
      languages: [
        { lang_name: 'Portuguese', proficiency_level: 'Native' },
        { lang_name: 'English', proficiency_level: 'Fluent' }
      ],
      hiddenSections: []
    }
  }
];
