// Adaptations for AllForge's workbench and semantic Go tokens. See docs/THEMES.md.
// Each palette supplies its own neutral surfaces and readable syntax colors.
export const presets = [
  {
    name:'AllForge Darcula', file:'darcula', type:'dark',
    ui:['2B2B2B','343639','343639','262728','3D4044','484B50','80B6F0','C4CBD1','A7ADB6','858C95','34495E','323437','373A3E','51555A','305888'],
    syntax:['79BB81','C997D8','F58979','F09C58','9CBF76','FFC66D','919798','A5C6E8']
  },
  {
    name:'AllForge Islands Light', file:'islands-light', type:'light',
    ui:['FFFFFF','F5F6F8','F5F6F8','FFFFFF','EDEFF3','DDE1E7','275FC1','22252B','535B67','687381','DDE9FF','F2F6FC','FFFFFF','C1C9D3','245ABE'],
    syntax:['197441','145BA8','B73433','184CB7','147641','825821','68737D','6B439E']
  },
  {
    name:'AllForge One Dark', file:'one-dark', type:'dark',
    ui:['282C34','21252B','21252B','1D2127','303640','363C47','70B8F4','ABB2BF','A0A9B7','818A99','353E50','2D323C','282D36','4A5262','355C84'],
    syntax:['98C379','DFA369','E57780','C678DD','98C379','61AFEF','8C96A7','E5C07B']
  },
  {
    name:'AllForge Nord', file:'nord', type:'dark',
    ui:['2E3440','282E38','282E38','272D38','3B4252','414A5A','88C0D0','ECEFF4','C0CBDB','99A8BF','424F63','353D4B','333C4A','536177','425F7C'],
    syntax:['A3BE8C','EBCB8B','E48B92','88ABD4','A3BE8C','88C0D0','96A5BE','8FBCBB']
  },
  {
    name:'AllForge Gruvbox', file:'gruvbox', type:'dark',
    ui:['282828','211F1D','211F1D','1D2021','383430','443F38','F6BD55','EBDBB2','C1B69F','A89984','4C443A','34312D','322F2B','61594C','6E4A2D'],
    syntax:['B8BB26','D3869B','FF8772','FB715E','B8BB26','FABD2F','AE9B84','83C5AA']
  },
  {
    name:'AllForge GitHub Light', file:'github-light', type:'light',
    ui:['FFFFFF','F6F8FA','F6F8FA','FFFFFF','EAEFF4','D8DEE4','0969DA','1F2328','525D69','687584','DDF0FF','F6F8FA','FFFFFF','C4CDD6','0960BB'],
    syntax:['1A7F37','0550AE','CF222E','CF222E','0A366B','8250DF','646D76','953800']
  }
] as const;
